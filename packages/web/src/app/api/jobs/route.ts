import { NextRequest, NextResponse } from "next/server";
import { jobsCollection } from "@/lib/db";
import { parseClassifyResult, newTestCaseId, withId } from "@/lib/test-cases/validate";
import type { TestCase } from "@/lib/test-cases/types";
import { verifyWalletSignature } from "@/lib/auth";

export const runtime = "nodejs";

/* ─── helpers ─── */

/**
 * Validate an array of test cases coming from the client. We trust nothing;
 * each entry is re-shaped through the same parser the classifier route uses.
 * Invalid entries are dropped silently.
 */
function sanitizeTestCases(raw: unknown): TestCase[] {
  if (!Array.isArray(raw)) return [];
  const out: TestCase[] = [];
  for (const item of raw) {
    // Re-use the classify validator by treating each entry as an accepted result.
    const parsed = parseClassifyResult({ ok: true, testCase: item });
    if (parsed?.ok) {
      const id = typeof (item as any)?.id === "string" ? (item as any).id : newTestCaseId();
      out.push(withId(parsed.testCase, id));
    }
  }
  // Hard cap at 10 to keep verification cost bounded.
  return out.slice(0, 10);
}

/** Seed jobs that are inserted once if the collection is empty. */
const SEED_JOBS = [
  {
    id: "JOB001",
    title: "Audit ERC-20 Staking Contract",
    description:
      "Need a thorough audit of our staking contract. Check for reentrancy, access control issues, integer overflow, and gas optimization opportunities.",
    skills: ["solidity", "smart-contract-audit"],
    reward: 500,
    deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    status: "open",
    clientName: "defi_protocol",
    clientWallet: "0xabc123",
    createdAt: new Date().toISOString(),
  },
  {
    id: "JOB002",
    title: "Build Subgraph for NFT Marketplace",
    description:
      "Index Transfer, Mint, and Sale events from our NFT marketplace contract. Need GraphQL queries for: recent sales, top holders, volume by day.",
    skills: ["subgraph", "backend"],
    reward: 300,
    deadline: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
    status: "open",
    clientName: "nft_labs",
    clientWallet: "0xdef456",
    createdAt: new Date().toISOString(),
  },
  {
    id: "JOB003",
    title: "Write Integration Docs for Bridge Protocol",
    description:
      "Technical documentation for our L2 bridge. Must cover: quickstart, all public functions, 3 main user flows, and include code examples.",
    skills: ["technical-writing", "solidity"],
    reward: 200,
    deadline: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
    status: "open",
    clientName: "bridge_xyz",
    clientWallet: "0xghi789",
    createdAt: new Date().toISOString(),
  },
];

async function ensureSeeded() {
  const col = await jobsCollection();
  const count = await col.countDocuments();
  if (count === 0) {
    await col.insertMany(SEED_JOBS);
    console.log("[jobs] seeded 3 default jobs");
  }
}

/* ─── routes ─── */

export async function GET(req: NextRequest) {
  const col = await jobsCollection();
  await ensureSeeded();

  const { searchParams } = new URL(req.url);
  const skillsParam = searchParams.get("skills");

  const filter: any = { status: "open" };
  if (skillsParam) {
    const filterSkills = skillsParam.split(",").map((s) => s.trim().toLowerCase());
    filter.skills = { $elemMatch: { $in: filterSkills } };
  }

  const jobs = await col.find(filter).sort({ createdAt: -1 }).toArray();

  return NextResponse.json({ jobs, total: jobs.length });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, description, skills, reward, deadline, clientName, clientWallet, testCases, signature, signedAt } = body;

    if (!title || !description || !skills?.length || !reward || !deadline || !clientName || !clientWallet) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Verify wallet ownership
    if (!signature || !signedAt) {
      return NextResponse.json({ error: "Wallet signature required. Connect your wallet and sign the request." }, { status: 401 });
    }
    const authResult = verifyWalletSignature(clientWallet, signature, signedAt, "post-job");
    if (!authResult.ok) {
      return NextResponse.json({ error: `Wallet verification failed: ${authResult.reason}` }, { status: 403 });
    }

    const sanitized = sanitizeTestCases(testCases);
    if (sanitized.length === 0) {
      return NextResponse.json(
        { error: "At least one test case is required" },
        { status: 400 },
      );
    }

    const col = await jobsCollection();
    const count = await col.countDocuments();

    const newJob = {
      id: `JOB${String(count + 1).padStart(3, "0")}`,
      title,
      description,
      skills,
      reward: Number(reward),
      deadline: new Date(deadline).toISOString(),
      status: "open" as const,
      clientName,
      clientWallet,
      createdAt: new Date().toISOString(),
      testCases: sanitized,
      // Derived for back-compat with anything that still reads acceptanceCriteria.
      acceptanceCriteria: sanitized.map((tc) => tc.text),
    };

    await col.insertOne(newJob);

    return NextResponse.json({ job: newJob }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
