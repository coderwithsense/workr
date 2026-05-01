import { NextRequest, NextResponse } from "next/server";
import { profileCache, key, type Profile } from "../_cache";

export const runtime = "nodejs";

/**
 * Mirror an on-chain profile write into the server-side read cache.
 *
 * The browser calls this AFTER kvSetClient returns a tx hash, so the next
 * GET /api/profile?wallet=… serves the freshly-saved record without waiting
 * on the KV indexer (which doesn't watch our stream id today).
 *
 * No signing here — anyone can warm the cache for any wallet. The data is
 * already public on-chain; this endpoint just speeds up reads.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { profile, txHash } = body ?? {};

    if (!profile || typeof profile !== "object") {
      return NextResponse.json({ error: "profile required" }, { status: 400 });
    }
    const wallet = profile.walletAddress;
    if (!wallet || !/^0x[a-fA-F0-9]{40}$/.test(wallet)) {
      return NextResponse.json({ error: "Invalid walletAddress" }, { status: 400 });
    }
    if (!profile.name || !profile.skills?.length) {
      return NextResponse.json(
        { error: "name and skills are required" },
        { status: 400 },
      );
    }

    const record: Profile = {
      walletAddress: wallet,
      name: String(profile.name),
      telegram: profile.telegram || null,
      skills: profile.skills,
      updatedAt: profile.updatedAt || new Date().toISOString(),
      iNFTTokenId: profile.iNFTTokenId ?? null,
      completedJobs: profile.completedJobs ?? 0,
      lastTxHash: txHash || profile.lastTxHash || undefined,
    };

    profileCache.set(key(wallet), record);
    return NextResponse.json({ profile: record, cached: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
