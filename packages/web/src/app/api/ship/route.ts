import { NextRequest, NextResponse } from "next/server";
import { serverChatComplete } from "@/lib/og/broker-server";
import { VERIFIER_SYSTEM } from "@/lib/og/prompts";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

async function submissionsCollection() {
  const db = await getDb();
  return db.collection("submissions");
}

/**
 * Ask 0G Compute to score the deliverable against acceptance criteria.
 */
async function aiVerify(args: {
  criteria: string[];
  deliverableUrl?: string | null;
  deliverableFile?: string | null;
  message?: string;
}): Promise<{
  passed: boolean;
  results: { criterion: string; pass: boolean; note: string }[];
}> {
  if (!args.criteria.length) return { passed: false, results: [] };

  const { content } = await serverChatComplete({
    messages: [
      { role: "system", content: VERIFIER_SYSTEM },
      {
        role: "user",
        content: `Criteria:\n${args.criteria.map((c, i) => `${i + 1}. ${c}`).join("\n")}\n\nDelivered:\n  url:  ${args.deliverableUrl ?? "(none)"}\n  file: ${args.deliverableFile ?? "(none)"}\n  worker note: ${args.message ?? "(none)"}`,
      },
    ],
    jsonMode: true,
    temperature: 0.1,
    max_tokens: 800,
  });

  try {
    const parsed = JSON.parse(content);
    const results = Array.isArray(parsed.results) ? parsed.results : [];
    const passed = results.length > 0 && results.every((r: any) => r.pass === true);
    return { passed, results };
  } catch {
    return { passed: false, results: [] };
  }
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
      acceptanceCriteria,
    } = body;

    if (!jobId || !walletAddress || (!deliverableUrl && !deliverableFile)) {
      return NextResponse.json(
        { error: "jobId, walletAddress, and a deliverable (url or file) are required" },
        { status: 400 },
      );
    }

    const col = await submissionsCollection();
    const count = await col.countDocuments();

    const submission: any = {
      submissionId: `SUB${String(count + 1).padStart(4, "0")}`,
      jobId,
      walletAddress,
      workerName,
      deliverableUrl: deliverableUrl || null,
      deliverableFile: deliverableFile || null,
      message: message || "",
      status: "pending_verification",
      submittedAt: new Date().toISOString(),
      verificationResult: null,
    };

    // Run AI verification against acceptance criteria
    let verification: Awaited<ReturnType<typeof aiVerify>> = {
      passed: false,
      results: [],
    };
    try {
      verification = await aiVerify({
        criteria: Array.isArray(acceptanceCriteria) ? acceptanceCriteria : [],
        deliverableUrl,
        deliverableFile,
        message,
      });
    } catch (e) {
      console.warn("[ship] verify failed:", (e as Error).message);
    }
    submission.verificationResult = verification;
    submission.status = verification.passed ? "verified" : "needs_review";

    await col.insertOne(submission);

    return NextResponse.json({
      submissionId: submission.submissionId,
      jobId: submission.jobId,
      status: submission.status,
      verification: submission.verificationResult,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const col = await submissionsCollection();
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");
  const wallet = searchParams.get("wallet");

  const filter: any = {};
  if (jobId) filter.jobId = jobId;
  if (wallet) filter.walletAddress = wallet;

  const submissions = await col.find(filter).sort({ submittedAt: -1 }).toArray();

  return NextResponse.json({ submissions });
}
