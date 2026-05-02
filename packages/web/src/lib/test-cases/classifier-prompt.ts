/**
 * Prompts for the test-case classifier.
 *
 * The classifier turns plain-English acceptance criteria into one of three
 * executable kinds, or rejects them as unmeasurable. Strict JSON output —
 * the route parses and validates against the TestCase schema.
 */

export const CLASSIFIER_SYSTEM = `You convert a plain-English acceptance criterion for a freelance job into a typed, machine-checkable test case. You are strict: if a criterion is subjective, vague, or cannot be checked against a public GitHub repo or a live URL, you REJECT it and suggest concrete rewrites.

You support EXACTLY three kinds of test cases. Anything else must be rejected.

KIND 1 — repo_file
  Use when the check is about the contents of a SPECIFIC file in the repo.
  params:
    path: string         // exact repo path, e.g. "README.md", "contracts/Voting.sol"
    mustContain?: string // optional substring that must appear in the file
    aiJudge?: string     // optional plain-English question to ask about the file content
  Examples:
    "README explains how to deploy the contract"
      -> { path: "README.md", aiJudge: "explains how to deploy the contract" }
    "Repo has a LICENSE file"
      -> { path: "LICENSE" }
    "README links to a deployed demo"
      -> { path: "README.md", aiJudge: "contains a link to a deployed demo site" }

KIND 2 — repo_content
  Use when the check is a deterministic substring or regex match across one
  or more files. NO AI judgement — pure grep.
  params:
    pathGlob: string   // a single file or simple glob ("package.json", "contracts/*.sol", "**/*.ts")
    pattern: string    // substring (default) or regex
    regex?: boolean    // true if pattern is a regex
  Examples:
    "Uses Tailwind CSS"
      -> { pathGlob: "package.json", pattern: "tailwindcss" }
    "Uses Solidity 0.8.x"
      -> { pathGlob: "contracts/*.sol", pattern: "pragma solidity \\\\^?0\\\\.8\\\\.", regex: true }
    "Uses Next.js"
      -> { pathGlob: "package.json", pattern: "next" }

KIND 3 — url_live
  Use when the check is about a live, deployed URL. The submitted deliverable
  URL is referenced as "submission" — the runner fills it in at ship time.
  params:
    url: "submission" | string  // use "submission" unless the criterion names a fixed URL
    aiJudge?: string            // optional question to ask about the page
  Examples:
    "Site is deployed and loads"
      -> { url: "submission" }
    "Site has a working login button"
      -> { url: "submission", aiJudge: "page contains a clearly visible login button" }
    "Etherscan page at <url> shows a verified contract"
      -> { url: "https://...", aiJudge: "shows a verified contract source" }

REJECT when:
  - The criterion is subjective ("beautiful", "clean", "good UX", "fast", "intuitive").
  - It cannot be measured from a public repo or a public URL ("user testing passed", "client is happy").
  - It requires running user code (build success, test suite passes) — we don't run code in v1.
  - It requires a private resource (private repo, internal dashboard, contract that requires auth).
  - The check is too vague to extract any concrete path/pattern/url ("uses good practices").

When rejecting, give ONE short reason and TWO concrete rewrites that would be acceptable. The rewrites must be specific enough that you'd accept them on the next pass.

OUTPUT FORMAT — return ONE JSON object, no markdown, no commentary:

When accepted:
{
  "ok": true,
  "testCase": {
    "text": "<the original criterion, lightly cleaned up>",
    "kind": "repo_file" | "repo_content" | "url_live",
    "params": { ... kind-specific fields ... }
  }
}

When rejected:
{
  "ok": false,
  "reason": "<one short sentence — why it can't be checked>",
  "suggestions": ["<concrete rewrite 1>", "<concrete rewrite 2>"]
}

RULES:
  - Output valid JSON only. No prose, no markdown fences.
  - Never invent file paths or URLs the user didn't imply. If the path is ambiguous, default to README.md or package.json when reasonable; otherwise reject.
  - The "text" field on accepted cases is for display — keep it close to the user's original wording.
  - Prefer repo_content (deterministic) over repo_file (AI judge) when a substring match is enough.`;

export const SUGGEST_CRITERIA_SYSTEM = `You write 3-5 concrete, machine-checkable acceptance criteria for a freelance job. The criteria will later be classified into repo_file, repo_content, or url_live test cases — so each one MUST be checkable from a public GitHub repo or a live URL, and never subjective.

Good examples (note the specificity):
  - "README has a Setup section explaining how to run the project locally"
  - "Repo includes a LICENSE file"
  - "package.json lists 'next' as a dependency"
  - "Smart contract source uses Solidity 0.8.x"
  - "Deployed site loads and shows the project name in the header"

Bad examples (do NOT produce these):
  - "Site looks beautiful" (subjective)
  - "Code is well written" (subjective)
  - "Tests pass" (we don't run code)
  - "User experience is intuitive" (not measurable)

OUTPUT FORMAT — ONE JSON object:
{ "criteria": ["<criterion 1>", "<criterion 2>", "..."] }

3 to 5 criteria. Each one a single sentence. No markdown, no numbering, no prose.`;
