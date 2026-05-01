import { NextRequest, NextResponse } from "next/server";
import { kvGet, kvSet, PROFILE_STREAM_ID } from "@/lib/og/storage-kv";

export const runtime = "nodejs";

/**
 * GET /api/profile/onchain?wallet=0x…
 *
 * Reads directly from the 0G KV indexer node — no cache.
 * Use this to verify whether the indexer has picked up a write yet.
 */
export async function GET(req: NextRequest) {
  const wallet = new URL(req.url).searchParams.get("wallet");
  if (!wallet || !/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
    return NextResponse.json({ error: "valid wallet param required" }, { status: 400 });
  }

  const key = wallet.toLowerCase();
  console.log(key)

  try {
    const profile = await Promise.race([
      kvGet(PROFILE_STREAM_ID, key),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000)),
    ]);
    
    if (!profile) {
      return NextResponse.json(
        { source: "0g-kv", streamId: PROFILE_STREAM_ID, key, profile: null, message: "not found on KV indexer" },
        { status: 404 },
      );
    }

    return NextResponse.json({ source: "0g-kv", streamId: PROFILE_STREAM_ID, key, profile });
  } catch (e: any) {
    return NextResponse.json(
      { source: "0g-kv", error: e.message },
      { status: 502 },
    );
  }
}

/**
 * POST /api/profile/onchain
 *
 * Writes a profile directly to 0G KV on-chain using the server's
 * OG_PRIVATE_KEY. Body: { walletAddress, name, telegram?, skills[] }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { walletAddress, name, telegram, skills } = body ?? {};

    if (!walletAddress || !/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      return NextResponse.json({ error: "valid walletAddress required" }, { status: 400 });
    }
    if (!name || !skills?.length) {
      return NextResponse.json({ error: "name and skills[] required" }, { status: 400 });
    }

    const key = walletAddress.toLowerCase();
    const profile = {
      walletAddress,
      name: String(name),
      telegram: telegram || null,
      skills,
      updatedAt: new Date().toISOString(),
      iNFTTokenId: null,
      completedJobs: 0,
    };

    const { txHash, rootHash } = await kvSet(PROFILE_STREAM_ID, key, profile);

    return NextResponse.json({
      source: "0g-kv",
      streamId: PROFILE_STREAM_ID,
      key,
      profile,
      tx: { txHash, rootHash },
    });
  } catch (e: any) {
    return NextResponse.json({ source: "0g-kv", error: e.message }, { status: 500 });
  }
}
