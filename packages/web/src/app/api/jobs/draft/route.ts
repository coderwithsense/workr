import { NextRequest, NextResponse } from "next/server";
import { serverChatComplete } from "@/lib/og/broker-server";

export const runtime = "nodejs";

const DRAFT_SYSTEM = `You help users turn plain-English job descriptions into structured job specs for a freelance marketplace.

Given a user's description, extract:
- title: short headline (5-10 words)
- description: clear 2-3 sentence scope of work
- skills: array of 1-3 slugs from ONLY: solidity, frontend, backend, devops, smart-contract-audit, subgraph, technical-writing, ui-ux, data-analysis, ai-ml
- reward: suggested reward in 0G tokens as a string (estimate based on complexity)

Return ONLY valid JSON:
{ "title": "...", "description": "...", "skills": ["..."], "reward": "..." }`;

/**
 * POST /api/jobs/draft
 * Body: { prompt, clientName?, clientWallet? }
 * Returns: { draft: { title, description, skills, reward } }
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { prompt } = body ?? {};

    if (!prompt || typeof prompt !== "string" || prompt.trim().length < 5) {
      return NextResponse.json(
        { error: "prompt is required (min 5 chars)" },
        { status: 400 },
      );
    }

    const { content } = await serverChatComplete({
      messages: [
        { role: "system", content: DRAFT_SYSTEM },
        { role: "user", content: prompt.trim() },
      ],
      jsonMode: true,
      temperature: 0.3,
      max_tokens: 400,
    });

    let draft;
    try {
      draft = JSON.parse(content);
    } catch {
      // Try extracting from markdown fences
      const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (match) {
        draft = JSON.parse(match[1]);
      } else {
        throw new Error("AI returned invalid JSON");
      }
    }

    return NextResponse.json({ draft });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
