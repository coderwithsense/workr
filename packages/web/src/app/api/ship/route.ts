import { NextRequest, NextResponse } from "next/server";

// In-memory submissions store
const submissions: any[] = [];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { jobId, walletAddress, workerName, deliverableUrl, deliverableFile, message } = body;

    if (!jobId || !walletAddress || (!deliverableUrl && !deliverableFile)) {
      return NextResponse.json(
        { error: "jobId, walletAddress, and a deliverable (url or file) are required" },
        { status: 400 }
      );
    }

    const submission = {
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
    };

    submissions.push(submission);

    // TODO: Append submission to 0G Storage Log (immutable audit trail)
    // TODO: Trigger 0G Compute AI verification agent
    // TODO: On pass → trigger 0G Chain escrow release
    // TODO: On pass → update worker's iNFT reputation

    return NextResponse.json({
      submissionId: submission.submissionId,
      jobId: submission.jobId,
      status: submission.status,
      message: "Submission received. AI verification in progress.",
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
