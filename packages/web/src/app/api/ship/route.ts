import { NextRequest, NextResponse } from "next/server";
import { getDb, jobsCollection } from "@/lib/db";
import type { TestCase, TestResult } from "@/lib/test-cases/types";
import { resolveGithubContext, runAll } from "@/lib/test-cases/run";
import { verifyWalletSignature } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 60;

async function submissionsCollection() {
  const db = await getDb();
  return db.collection("submissions");
}

/**
 * Roll per-test results into a submission status.
 *   - any fail → needs_review
 *   - all pass → verified
 *   - otherwise (inconclusive present) → needs_review
 */
function rollUpStatus(results: TestResult[]): "verified" | "needs_review" {
  if (results.length === 0) return "needs_review";
  if (results.every((r) => r.status === "pass")) return "verified";
  return "needs_review";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      jobId,
      walletAddress,
      workerName,
      deliverableUrl,
      deliverableFile,
      message,
      signature,
      signedAt,
    } = body;

    if (!jobId || !walletAddress || (!deliverableUrl && !deliverableFile)) {
      return NextResponse.json(
        { error: "jobId, walletAddress, and a deliverable (url or file) are required" },
        { status: 400 },
      );
    }

    // Verify wallet ownership
    if (!signature || !signedAt) {
      return NextResponse.json(
        { error: "Wallet signature required. Connect your wallet and sign the request." },
        { status: 401 },
      );
    }
    const authResult = verifyWalletSignature(walletAddress, signature, signedAt, "ship-work");
    if (!authResult.ok) {
      return NextResponse.json(
        { error: `Wallet verification failed: ${authResult.reason}` },
        { status: 403 },
      );
    }

    // Job is the source of truth for test cases — never trust the client.
    const jobs = await jobsCollection();
    const job: any = await jobs.findOne({ id: jobId });
    if (!job) {
      return NextResponse.json({ error: `job ${jobId} not found` }, { status: 404 });
    }
    const testCases: TestCase[] = Array.isArray(job.testCases) ? job.testCases : [];

    // Resolve GitHub context once (default branch, etc).
    const github = await resolveGithubContext(deliverableUrl);

    let testResults: TestResult[] = [];
    if (testCases.length > 0) {
      try {
        testResults = await runAll(testCases, { deliverableUrl, github });
      } catch (e) {
        console.warn("[ship] runAll failed:", (e as Error).message);
      }
    }

    const status = testCases.length > 0 ? rollUpStatus(testResults) : "needs_review";

    const col = await submissionsCollection();
    const count = await col.countDocuments();

    const submission = {
      submissionId: `SUB${String(count + 1).padStart(4, "0")}`,
      jobId,
      walletAddress,
      workerName,
      deliverableUrl: deliverableUrl || null,
      deliverableFile: deliverableFile || null,
      message: message || "",
      status,
      submittedAt: new Date().toISOString(),
      testResults,
      // Back-compat shape so older readers still get something usable.
      verificationResult: legacyShape(testCases, testResults),
    };

    await col.insertOne(submission);

    return NextResponse.json({
      submissionId: submission.submissionId,
      jobId: submission.jobId,
      status: submission.status,
      testCases,
      testResults,
      verification: submission.verificationResult,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

/** Map new-shape results to the {results: [{criterion, pass, note}]} shape. */
function legacyShape(testCases: TestCase[], results: TestResult[]) {
  const byId = new Map(results.map((r) => [r.testCaseId, r]));
  return {
    passed: results.length > 0 && results.every((r) => r.status === "pass"),
    results: testCases.map((tc) => {
      const r = byId.get(tc.id);
      return {
        criterion: tc.text,
        pass: r?.status === "pass",
        note: r?.evidence ?? "no result",
      };
    }),
  };
}

export async function GET(req: NextRequest) {
  const col = await submissionsCollection();
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");
  const wallet = searchParams.get("wallet");
  const submissionId = searchParams.get("submissionId");

  const filter: any = {};
  if (submissionId) filter.submissionId = submissionId;
  if (jobId) filter.jobId = jobId;
  if (wallet) filter.walletAddress = wallet;

  const submissions = await col.find(filter).sort({ submittedAt: -1 }).toArray();

  return NextResponse.json({ submissions });
}
