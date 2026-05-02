/**
 * Test case types for job acceptance verification.
 *
 * A test case is the executable form of a plain-English acceptance criterion.
 * The classifier turns "uses Tailwind CSS" into a typed TestCase that a
 * deterministic runner can later check against a submitted repo or URL.
 *
 * Three kinds for v1 — anything that doesn't fit gets rejected at authoring
 * time so the verifier never has to hallucinate verdicts.
 */

export type TestCaseKind = "repo_file" | "repo_content" | "url_live";

export type RepoFileParams = {
  /** Path within the repo, e.g. "README.md" or "contracts/Voting.sol". */
  path: string;
  /** Substring that must appear in the file. Optional — pure existence check if unset. */
  mustContain?: string;
  /**
   * Plain-English question for the AI judge to answer about the file content.
   * Optional — when set, the runner fetches the file and asks the model.
   */
  aiJudge?: string;
};

export type RepoContentParams = {
  /**
   * File or glob pattern to look in. Keep simple: a single filename
   * ("package.json") or a glob ("contracts/*.sol").
   */
  pathGlob: string;
  /** Pattern to grep for. */
  pattern: string;
  /** When true, `pattern` is interpreted as a JS regex. */
  regex?: boolean;
};

export type UrlLiveParams = {
  /**
   * Either the literal string "submission" (use the deliverable URL provided
   * at ship time) or an explicit URL captured at job-posting time.
   */
  url: "submission" | string;
  /** Plain-English question for the AI judge to answer about the page. */
  aiJudge?: string;
};

export type TestCase =
  | { id: string; text: string; kind: "repo_file"; params: RepoFileParams }
  | { id: string; text: string; kind: "repo_content"; params: RepoContentParams }
  | { id: string; text: string; kind: "url_live"; params: UrlLiveParams };

/** Distributive omit so the discriminated union survives. */
type DistributiveOmit<T, K extends keyof any> = T extends any ? Omit<T, K> : never;

export type TestCaseDraft = DistributiveOmit<TestCase, "id">;

export type ClassifyAccepted = { ok: true; testCase: TestCaseDraft };
export type ClassifyRejected = {
  ok: false;
  reason: string;
  /** Two concrete rewrites the human can click to accept. */
  suggestions: string[];
};
export type ClassifyResult = ClassifyAccepted | ClassifyRejected;

export type TestResultStatus = "pass" | "fail" | "inconclusive";

export type TestResult = {
  testCaseId: string;
  status: TestResultStatus;
  /** Short, human-readable evidence line. */
  evidence: string;
  /** Longer reasoning when an AI judge was invoked. */
  reasoning?: string;
  durationMs: number;
};

/** Human-readable label for the kind pill in the UI. */
export function kindLabel(kind: TestCaseKind): string {
  switch (kind) {
    case "repo_file":
      return "checks file content";
    case "repo_content":
      return "checks file pattern";
    case "url_live":
      return "checks live site";
  }
}
