/**
 * Runtime validation for classifier output. The model is instructed to
 * produce strict JSON, but we never trust it — we re-shape and reject
 * anything that doesn't match the expected TestCase schema.
 */

import type {
  ClassifyResult,
  TestCaseDraft,
  TestCaseKind,
} from "./types";

const VALID_KINDS: TestCaseKind[] = ["repo_file", "repo_content", "url_live"];

function isString(x: unknown): x is string {
  return typeof x === "string" && x.length > 0;
}

function validateDraft(raw: any): TestCaseDraft | null {
  if (!raw || typeof raw !== "object") return null;
  const text = isString(raw.text) ? raw.text.trim() : null;
  const kind = raw.kind;
  if (!text || !VALID_KINDS.includes(kind)) return null;
  const p = raw.params;
  if (!p || typeof p !== "object") return null;

  if (kind === "repo_file") {
    if (!isString(p.path)) return null;
    return {
      text,
      kind,
      params: {
        path: p.path.trim(),
        ...(isString(p.mustContain) ? { mustContain: p.mustContain } : {}),
        ...(isString(p.aiJudge) ? { aiJudge: p.aiJudge } : {}),
      },
    };
  }

  if (kind === "repo_content") {
    if (!isString(p.pathGlob) || !isString(p.pattern)) return null;
    return {
      text,
      kind,
      params: {
        pathGlob: p.pathGlob.trim(),
        pattern: p.pattern,
        ...(p.regex === true ? { regex: true } : {}),
      },
    };
  }

  // url_live
  const url = p.url;
  if (url !== "submission" && !isString(url)) return null;
  return {
    text,
    kind,
    params: {
      url,
      ...(isString(p.aiJudge) ? { aiJudge: p.aiJudge } : {}),
    },
  };
}

export function parseClassifyResult(raw: any): ClassifyResult | null {
  if (!raw || typeof raw !== "object") return null;

  if (raw.ok === true) {
    const tc = validateDraft(raw.testCase);
    if (!tc) return null;
    return { ok: true, testCase: tc };
  }

  if (raw.ok === false) {
    const reason = isString(raw.reason) ? raw.reason.trim() : null;
    const suggestions = Array.isArray(raw.suggestions)
      ? raw.suggestions.filter(isString).slice(0, 4)
      : [];
    if (!reason) return null;
    return { ok: false, reason, suggestions };
  }

  return null;
}

/**
 * Best-effort JSON extraction. The model occasionally wraps JSON in markdown
 * fences despite being told not to.
 */
export function extractJson(content: string): any | null {
  if (!content) return null;
  try {
    return JSON.parse(content);
  } catch {
    /* try fenced block */
  }
  const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (match) {
    try {
      return JSON.parse(match[1]);
    } catch {
      return null;
    }
  }
  return null;
}

/** Stable id generator for new test cases. */
export function newTestCaseId(): string {
  // tc_<8 hex>
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(4)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `tc_${hex}`;
}

/**
 * Attach an id to a TestCaseDraft, preserving the discriminated union so
 * callers don't need to re-narrow. Spreading a union loses the kind→params
 * correlation in TS, so we switch on kind explicitly.
 */
export function withId(draft: import("./types").TestCaseDraft, id: string): import("./types").TestCase {
  if (draft.kind === "repo_file") return { id, text: draft.text, kind: "repo_file", params: draft.params };
  if (draft.kind === "repo_content") return { id, text: draft.text, kind: "repo_content", params: draft.params };
  return { id, text: draft.text, kind: "url_live", params: draft.params };
}
