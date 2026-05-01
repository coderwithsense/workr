import { NextRequest, NextResponse } from "next/server";
import { uploadJson } from "@/lib/og/storage";
import { serverChatComplete } from "@/lib/og/broker-server";
import { VERIFIER_SYSTEM } from "@/lib/og/prompts";

export const runtime = "nodejs";

// In-memory submissions store. Canonical record lives on 0G Storage.
const submissions: any[] = [];

/**
 * Ask 0G Compute to score the deliverable against acceptance criteria.
 * Returns one boolean per criterion, plus a short note. The route caller
 * passes the criteria array — we don't fetch the job here to keep this
 * module decoupled from the jobs index.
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
        content: `Criteria:
${args.criteria.map((c, i) => `${i + 1}. ${c}`).join("\n")}

Delivered:
  url:  ${args.deliverableUrl ?? "(none)"}
  file: ${args.deliverableFile ?? "(none)"}
  worker note: ${args.message ?? "(none)"}`,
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

    const submission: any = {
      submissionId: `SUB${String(submissions.length + 1).padStart(4, "0")}`,
      jobId,
      walletAddress,
      workerName,
      deliverableUrl: deliverableUrl || null,
      deliverableFile: deliverableFile || null,
      message: message || "",
      status: "pending_verification",
      submittedAt: new Date().toISOString(),
      verificationResult: null,
      submissionRootHash: null,
      reportRootHash: null,
    };

    // 1. Append the submission itself to 0G Storage (immutable audit trail).
    try {
      const r = await uploadJson(submission);
      submission.submissionRootHash = r.rootHash;
    } catch (e) {
      console.warn("[ship] submission upload failed:", (e as Error).message);
    }

    // 2. Run AI verification. Caller can pass criteria explicitly (cheaper,
    //    avoids re-reading the job spec) — fall back to empty array.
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

    // 3. Persist the verification report alongside the submission.
    try {
      const r = await uploadJson({
        submissionId: submission.submissionId,
        jobId,
        verification,
        verifiedAt: new Date().toISOString(),
      });
      submission.reportRootHash = r.rootHash;
    } catch (e) {
      console.warn("[ship] report upload failed:", (e as Error).message);
    }

    submissions.push(submission);

    // TODO: On verified → trigger 0G Chain escrow release
    // TODO: On verified → update worker's iNFT reputation

    return NextResponse.json({
      submissionId: submission.submissionId,
      jobId: submission.jobId,
      status: submission.status,
      verification: submission.verificationResult,
      submissionRootHash: submission.submissionRootHash,
      reportRootHash: submission.reportRootHash,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");
  const wallet = searchParams.get("wallet");

  let result = submissions;
  if (jobId) result = result.filter((s) => s.jobId === jobId);
  if (wallet) result = result.filter((s) => s.walletAddress === wallet);

  return NextResponse.json({ submissions: result });
}
