import { NextRequest, NextResponse } from "next/server";
import { jobsCollection } from "@/lib/db";
import { uploadJson } from "@/lib/og/storage";
import { serverChatComplete } from "@/lib/og/broker-server";
import { ACCEPTANCE_CRITERIA_SYSTEM } from "@/lib/og/prompts";

export const runtime = "nodejs";

/* ─── helpers ─── */

async function generateAcceptanceCriteria(spec: {
  title: string;
  description: string;
  skills: string[];
  reward: number;
}): Promise<string[]> {
  const { content } = await serverChatComplete({
    messages: [
      { role: "system", content: ACCEPTANCE_CRITERIA_SYSTEM },
      {
        role: "user",
        content: `Title: ${spec.title}\nDescription: ${spec.description}\nSkills: ${spec.skills.join(", ")}\nReward: ${spec.reward} 0G`,
      },
    ],
    jsonMode: true,
    temperature: 0.3,
    max_tokens: 500,
  });
  try {
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed.criteria)) return parsed.criteria.filter((x: unknown) => typeof x === "string");
    if (Array.isArray(parsed)) return parsed.filter((x: unknown) => typeof x === "string");
    return [];
  } catch {
    return [];
  }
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
    const { title, description, skills, reward, deadline, clientName, clientWallet } = body;

    if (!title || !description || !skills?.length || !reward || !deadline || !clientName || !clientWallet) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const col = await jobsCollection();
    const count = await col.countDocuments();

    const baseJob = {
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
    };

    // Best-effort: ask 0G Compute for acceptance criteria.
    let acceptanceCriteria: string[] = [];
    try {
      acceptanceCriteria = await generateAcceptanceCriteria({
        title,
        description,
        skills,
        reward: Number(reward),
      });
    } catch (e) {
      console.warn("[jobs] acceptance criteria gen failed:", (e as Error).message);
    }

    // Best-effort: persist canonical spec on 0G Storage.
    let specRootHash: string | null = null;
    try {
      const r = await uploadJson({ ...baseJob, acceptanceCriteria });
      specRootHash = r.rootHash;
    } catch (e) {
      console.warn("[jobs] storage upload failed:", (e as Error).message);
    }

    const newJob = { ...baseJob, acceptanceCriteria, specRootHash };
    await col.insertOne(newJob);

    return NextResponse.json({ job: newJob }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
