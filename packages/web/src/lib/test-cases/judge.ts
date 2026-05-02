/**
 * Tiny grounded AI judge. Given a chunk of evidence (file content or HTML
 * text) and a plain-English question, return pass/fail + a short reason.
 *
 * This is the only AI call in the verification pipeline. The runners feed
 * it real bytes — never URLs to guess at — so verdicts are grounded.
 */

import { serverChatComplete } from "@/lib/og/broker-server";
import { extractJson } from "./validate";

const JUDGE_SYSTEM = `You are a strict but fair verifier. Given a question and a chunk of evidence (file content or page text), decide whether the evidence clearly satisfies the question.

Rules:
  - Only mark pass=true if the evidence concretely satisfies the question.
  - If you cannot tell from the evidence given, mark pass=false with a short reason.
  - Keep the "note" under 14 words. No prose.

Return ONE JSON object:
  { "pass": true|false, "note": "<= 14 words" }`;

const MAX_EVIDENCE_BYTES = 12_000;

export type Judgement = { pass: boolean; note: string };

/**
 * Ask the judge whether `evidence` satisfies `question`. Truncates evidence
 * so a single oversized file doesn't blow the token budget.
 */
export async function aiJudge(
  question: string,
  evidence: string,
  evidenceLabel: string,
): Promise<Judgement> {
  const trimmed =
    evidence.length > MAX_EVIDENCE_BYTES
      ? evidence.slice(0, MAX_EVIDENCE_BYTES) + "\n\n[truncated]"
      : evidence;

  const { content } = await serverChatComplete({
    messages: [
      { role: "system", content: JUDGE_SYSTEM },
      {
        role: "user",
        content: `Question: ${question}\n\n${evidenceLabel}:\n---\n${trimmed}\n---`,
      },
    ],
    jsonMode: true,
    temperature: 0.1,
    max_tokens: 120,
  });

  const raw = extractJson(content);
  const pass = raw?.pass === true;
  const note =
    typeof raw?.note === "string" && raw.note.trim()
      ? raw.note.trim().slice(0, 120)
      : pass
        ? "matches"
        : "evidence not sufficient";
  return { pass, note };
}
