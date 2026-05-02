import { NextRequest, NextResponse } from "next/server";
import { serverChatComplete } from "@/lib/og/broker-server";
import { CLASSIFIER_SYSTEM } from "@/lib/test-cases/classifier-prompt";
import { extractJson, parseClassifyResult } from "@/lib/test-cases/validate";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text) {
      return NextResponse.json({ error: "Missing 'text'" }, { status: 400 });
    }
    if (text.length > 400) {
      return NextResponse.json(
        { error: "Criterion too long (max 400 chars)" },
        { status: 400 },
      );
    }

    const jobContext = body?.jobContext;
    const ctxLine =
      jobContext?.title || jobContext?.description
        ? `Job context — title: ${jobContext.title ?? ""}\ndescription: ${jobContext.description ?? ""}\n\n`
        : "";

    const { content } = await serverChatComplete({
      messages: [
        { role: "system", content: CLASSIFIER_SYSTEM },
        { role: "user", content: `${ctxLine}Criterion: ${text}` },
      ],
      jsonMode: true,
      temperature: 0.1,
      max_tokens: 350,
    });

    const raw = extractJson(content);
    const result = parseClassifyResult(raw);

    if (!result) {
      // Model returned malformed output — treat as a soft rejection so the
      // UI can show something useful rather than crashing.
      return NextResponse.json({
        ok: false,
        reason: "couldn't classify this criterion — try rephrasing more concretely",
        suggestions: [],
      });
    }

    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? "classify failed" },
      { status: 500 },
    );
  }
}
