/**
 * Runners for the three v1 test-case kinds. Each runner takes a TestCase and
 * a SubmissionContext and returns a TestResult. Runners never throw — they
 * convert errors into "inconclusive" results so one flaky check can't fail
 * the whole run.
 */

import type { TestCase, TestResult } from "./types";
import { aiJudge } from "./judge";
import {
  fetchFile,
  fileExists,
  getDefaultBranch,
  listMatchingFiles,
  parseGithubUrl,
  type GhContext,
} from "./github";

export type SubmissionContext = {
  /** The deliverable URL the worker submitted (often a GitHub repo). */
  deliverableUrl?: string | null;
  /** Cached GitHub context, resolved once per submission. */
  github?: GhContext | null;
};

const PER_RUNNER_TIMEOUT_MS = 15_000;
const URL_FETCH_TIMEOUT_MS = 10_000;

/** Resolve the GitHub context once for the whole run. Null if URL isn't a repo. */
export async function resolveGithubContext(
  url?: string | null,
): Promise<GhContext | null> {
  if (!url) return null;
  const repo = parseGithubUrl(url);
  if (!repo) return null;
  const branch = await getDefaultBranch(repo);
  return { ...repo, branch };
}

/** Run a single test case against a submission. Always resolves to a result. */
export async function runTestCase(
  tc: TestCase,
  ctx: SubmissionContext,
): Promise<TestResult> {
  const start = Date.now();
  try {
    const result = await withTimeout(dispatch(tc, ctx), PER_RUNNER_TIMEOUT_MS);
    return finalize(tc, start, result);
  } catch (e: any) {
    return inconclusive(tc, start, e?.message === "timeout" ? "check timed out" : (e?.message ?? "runner error"));
  }
}

/** Run all test cases for a submission in parallel. */
export async function runAll(
  testCases: TestCase[],
  ctx: SubmissionContext,
): Promise<TestResult[]> {
  return Promise.all(testCases.map((tc) => runTestCase(tc, ctx)));
}

/* ─── dispatcher ─── */

function dispatch(
  tc: TestCase,
  ctx: SubmissionContext,
): Promise<RunnerResult> {
  if (tc.kind === "repo_file") return runRepoFile(tc, ctx);
  if (tc.kind === "repo_content") return runRepoContent(tc, ctx);
  return runUrlLive(tc, ctx);
}

/* ─── runners ─── */

type RunnerResult = {
  status: "pass" | "fail" | "inconclusive";
  evidence: string;
  reasoning?: string;
};

async function runRepoFile(
  tc: Extract<TestCase, { kind: "repo_file" }>,
  ctx: SubmissionContext,
): Promise<RunnerResult> {
  if (!ctx.github) return { status: "inconclusive", evidence: "no GitHub repo URL" };

  const { path, mustContain, aiJudge: judgeQuestion } = tc.params;

  // No content needed → cheap HEAD check.
  if (!mustContain && !judgeQuestion) {
    const exists = await fileExists(ctx.github, path);
    return exists
      ? { status: "pass", evidence: `${path} exists` }
      : { status: "fail", evidence: `${path} not found` };
  }

  const file = await fetchFile(ctx.github, path);
  if (!file) return { status: "fail", evidence: `${path} not found` };

  if (mustContain && !file.content.includes(mustContain)) {
    return {
      status: "fail",
      evidence: `${path} doesn't contain "${ellipsize(mustContain, 60)}"`,
    };
  }

  if (judgeQuestion) {
    const j = await aiJudge(judgeQuestion, file.content, `File: ${path}`);
    return {
      status: j.pass ? "pass" : "fail",
      evidence: `${path}: ${j.note}`,
      reasoning: j.note,
    };
  }

  return { status: "pass", evidence: `${path} contains "${ellipsize(mustContain!, 60)}"` };
}

async function runRepoContent(
  tc: Extract<TestCase, { kind: "repo_content" }>,
  ctx: SubmissionContext,
): Promise<RunnerResult> {
  if (!ctx.github) return { status: "inconclusive", evidence: "no GitHub repo URL" };

  const { pathGlob, pattern, regex } = tc.params;
  const matcher = regex ? safeRegex(pattern) : null;
  if (regex && !matcher) {
    return { status: "inconclusive", evidence: `invalid regex: ${pattern}` };
  }

  const paths = await listMatchingFiles(ctx.github, pathGlob);
  if (paths.length === 0) {
    return { status: "fail", evidence: `no files matched ${pathGlob}` };
  }

  for (const p of paths) {
    const file = await fetchFile(ctx.github, p);
    if (!file) continue;
    const hit = matcher ? matcher.test(file.content) : file.content.includes(pattern);
    if (hit) {
      return {
        status: "pass",
        evidence: `${regex ? "regex" : "match"} "${ellipsize(pattern, 40)}" in ${p}`,
      };
    }
  }
  return {
    status: "fail",
    evidence: `pattern "${ellipsize(pattern, 40)}" not found in ${pathGlob}`,
  };
}

async function runUrlLive(
  tc: Extract<TestCase, { kind: "url_live" }>,
  ctx: SubmissionContext,
): Promise<RunnerResult> {
  const target = tc.params.url === "submission" ? ctx.deliverableUrl : tc.params.url;
  if (!target) return { status: "inconclusive", evidence: "no URL provided" };

  let res: Response;
  try {
    res = await fetchWithTimeout(target, URL_FETCH_TIMEOUT_MS);
  } catch (e: any) {
    return { status: "fail", evidence: `fetch failed: ${e?.message ?? "network error"}` };
  }

  if (!res.ok) {
    return { status: "fail", evidence: `HTTP ${res.status} from ${shorten(target)}` };
  }

  if (!tc.params.aiJudge) {
    return { status: "pass", evidence: `HTTP ${res.status} from ${shorten(target)}` };
  }

  const html = await res.text();
  const text = stripHtml(html);
  const j = await aiJudge(tc.params.aiJudge, text, `Page: ${shorten(target)}`);
  return {
    status: j.pass ? "pass" : "fail",
    evidence: `${shorten(target)}: ${j.note}`,
    reasoning: j.note,
  };
}

/* ─── shared helpers ─── */

function finalize(tc: TestCase, start: number, r: RunnerResult): TestResult {
  return {
    testCaseId: tc.id,
    status: r.status,
    evidence: r.evidence,
    ...(r.reasoning ? { reasoning: r.reasoning } : {}),
    durationMs: Date.now() - start,
  };
}

function inconclusive(tc: TestCase, start: number, evidence: string): TestResult {
  return {
    testCaseId: tc.id,
    status: "inconclusive",
    evidence,
    durationMs: Date.now() - start,
  };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("timeout")), ms),
    ),
  ]);
}

async function fetchWithTimeout(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal, redirect: "follow" });
  } finally {
    clearTimeout(timer);
  }
}

function safeRegex(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern);
  } catch {
    return null;
  }
}

/** Strip tags and collapse whitespace so the AI sees readable text, not markup. */
function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shorten(url: string, max = 60): string {
  return url.length > max ? url.slice(0, max - 3) + "..." : url;
}

function ellipsize(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}
