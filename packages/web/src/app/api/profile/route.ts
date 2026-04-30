import { NextRequest, NextResponse } from "next/server";

// In-memory profiles store
const profiles: any[] = [];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, walletAddress, telegram, skills } = body;

    if (!name || !walletAddress || !skills?.length) {
      return NextResponse.json(
        { error: "name, walletAddress, and skills are required" },
        { status: 400 }
      );
    }

    if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return NextResponse.json(
        { error: "Invalid wallet address" },
        { status: 400 }
      );
    }

    const existing = profiles.findIndex((p) => p.walletAddress === walletAddress);

    const profile = {
      walletAddress,
      name,
      telegram: telegram || null,
      skills,
      updatedAt: new Date().toISOString(),
      // TODO: iNFT tokenId — minted on 0G Chain (ERC-7857)
      iNFTTokenId: null,
      // TODO: completedJobs — fetched from 0G Storage Log
      completedJobs: 0,
    };

    if (existing >= 0) {
      profiles[existing] = profile;
    } else {
      profiles.push(profile);
      // TODO: Mint iNFT for new worker on 0G Chain
      // TODO: Register profile on 0G Storage KV
    }

    return NextResponse.json({ profile, message: "Profile saved" });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const wallet = searchParams.get("wallet");

  if (!wallet) {
    return NextResponse.json({ error: "wallet param required" }, { status: 400 });
  }

  const profile = profiles.find((p) => p.walletAddress === wallet);

  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  return NextResponse.json({ profile });
}
