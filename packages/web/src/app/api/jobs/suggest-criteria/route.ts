import { NextRequest, NextResponse } from "next/server";
import { serverChatComplete } from "@/lib/og/broker-server";
import { SUGGEST_CRITERIA_SYSTEM } from "@/lib/test-cases/classifier-prompt";
import { extractJson } from "@/lib/test-cases/validate";

export const runtime = "nodejs";

/**
 * Returns 3-5 plain-English starter criteria for a job. Each one is a
 * candidate the poster can drop into the classifier — we don't pre-classify
 * here because the poster might want to edit the wording first.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const description =
      typeof body?.description === "string" ? body.description.trim() : "";
    const skills: string[] = Array.isArray(body?.skills)
      ? body.skills.filter((s: unknown) => typeof s === "string")
      : [];

    if (!title && !description) {
      return NextResponse.json(
        { error: "Need at least a title or description" },
        { status: 400 },
      );
    }

    const { content } = await serverChatComplete({
      messages: [
        { role: "system", content: SUGGEST_CRITERIA_SYSTEM },
        {
          role: "user",
          content: `Title: ${title}\nDescription: ${description}\nSkills: ${skills.join(", ")}`,
        },
      ],
      jsonMode: true,
      temperature: 0.4,
      max_tokens: 400,
    });

    const raw = extractJson(content);
    const arr = Array.isArray(raw?.criteria)
      ? raw.criteria.filter((x: unknown) => typeof x === "string" && x.length > 0)
      : [];

    return NextResponse.json({ criteria: arr.slice(0, 5) });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? "suggest failed" },
      { status: 500 },
    );
  }
}
