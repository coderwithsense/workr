import { NextRequest, NextResponse } from "next/server";
import { profileCache, key } from "./_cache";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const wallet = searchParams.get("wallet");
  if (!wallet) {
    return NextResponse.json({ error: "wallet param required" }, { status: 400 });
  }

  const cached = profileCache.get(key(wallet));
  if (cached) return NextResponse.json({ profile: cached });

  return NextResponse.json({ error: "Profile not found" }, { status: 404 });
}
