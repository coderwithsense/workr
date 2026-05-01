import { NextRequest, NextResponse } from "next/server";
import { kvGet, PROFILE_STREAM_ID } from "@/lib/og/storage-kv";
import { profileCache, key, type Profile } from "./_cache";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const wallet = searchParams.get("wallet");
  if (!wallet) {
    return NextResponse.json({ error: "wallet param required" }, { status: 400 });
  }
  const k = key(wallet);

  const hot = profileCache.get(k);
  if (hot) return NextResponse.json({ profile: hot });

  // Race the KV read against a 5s timeout so a slow node returns 404 quickly.
  try {
    const fromKv = await Promise.race([
      kvGet<Profile>(PROFILE_STREAM_ID, k),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);
    if (fromKv) {
      profileCache.set(k, fromKv);
      return NextResponse.json({ profile: fromKv });
    }
  } catch (e) {
    console.warn("[profile] kv get failed:", (e as Error).message);
  }

  return NextResponse.json({ error: "Profile not found" }, { status: 404 });
}
