/**
 * Tiny GitHub client for v1 test-case verification.
 *
 * Public repos only. We use:
 *   - the REST API for repo metadata (default branch)
 *   - raw.githubusercontent.com for file content
 *   - the search/code path for content greps when a single file isn't enough
 *
 * No auth, no cloning, no node_modules. The runner never executes user code.
 */

const RAW = "https://raw.githubusercontent.com";
const API = "https://api.github.com";
const FETCH_TIMEOUT_MS = 8_000;
const MAX_FILE_BYTES = 256 * 1024; // 256 KB per file is plenty for READMEs / configs.

export type GhRepo = { owner: string; repo: string };

export type GhContext = GhRepo & { branch: string };

/** Parse "https://github.com/owner/repo[/...]" into {owner, repo}. */
export function parseGithubUrl(raw: string): GhRepo | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/^(www\.)?github\.com$/i.test(url.hostname)) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/, "");
  if (!owner || !repo) return null;
  return { owner, repo };
}

async function fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Resolve the default branch for a repo. Returns "main" as a fallback. */
export async function getDefaultBranch({ owner, repo }: GhRepo): Promise<string> {
  try {
    const res = await fetchWithTimeout(`${API}/repos/${owner}/${repo}`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) return "main";
    const data = await res.json();
    return typeof data?.default_branch === "string" && data.default_branch
      ? data.default_branch
      : "main";
  } catch {
    return "main";
  }
}

/**
 * Fetch a file. Returns null on 404. Truncates oversized files to MAX_FILE_BYTES
 * so a runaway repo can't blow through the request memory budget.
 */
export async function fetchFile(
  ctx: GhContext,
  path: string,
): Promise<{ content: string; truncated: boolean } | null> {
  const clean = path.replace(/^\/+/, "");
  const url = `${RAW}/${ctx.owner}/${ctx.repo}/${ctx.branch}/${clean}`;
  const res = await fetchWithTimeout(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`fetch ${path}: ${res.status}`);
  const buf = await res.arrayBuffer();
  const truncated = buf.byteLength > MAX_FILE_BYTES;
  const slice = truncated ? buf.slice(0, MAX_FILE_BYTES) : buf;
  return { content: new TextDecoder("utf-8").decode(slice), truncated };
}

/** Cheap test for file existence — uses HEAD to avoid downloading bytes. */
export async function fileExists(ctx: GhContext, path: string): Promise<boolean> {
  const clean = path.replace(/^\/+/, "");
  const url = `${RAW}/${ctx.owner}/${ctx.repo}/${ctx.branch}/${clean}`;
  try {
    const res = await fetchWithTimeout(url, { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Resolve a glob to a list of repo-relative paths via the GitHub git tree API.
 * Supports the patterns we promised the classifier:
 *   - exact path: "package.json"
 *   - single-segment glob: "contracts/*.sol"
 *   - recursive glob: "**\/*.ts"
 *
 * Limited to the first 1000 files of the recursive tree (GitHub caps at 100k
 * but we never need that many).
 */
export async function listMatchingFiles(
  ctx: GhContext,
  pathGlob: string,
): Promise<string[]> {
  // Fast path: exact file (no glob characters).
  if (!pathGlob.includes("*")) return [pathGlob.replace(/^\/+/, "")];

  const res = await fetchWithTimeout(
    `${API}/repos/${ctx.owner}/${ctx.repo}/git/trees/${ctx.branch}?recursive=1`,
    { headers: { Accept: "application/vnd.github+json" } },
  );
  if (!res.ok) return [];
  const data = await res.json();
  const tree: Array<{ path: string; type: string }> = Array.isArray(data?.tree)
    ? data.tree
    : [];
  const re = globToRegex(pathGlob);
  return tree
    .filter((e) => e.type === "blob" && re.test(e.path))
    .map((e) => e.path)
    .slice(0, 50); // cap files-checked-per-criterion
}

/** Convert a simple glob into a JS RegExp. Handles `*` and `**`. */
function globToRegex(glob: string): RegExp {
  // Escape regex specials except * and /.
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        re += ".*";
        i++;
        // Eat a following `/` if present so `**/foo` matches `foo` too.
        if (glob[i + 1] === "/") i++;
      } else {
        re += "[^/]*";
      }
    } else if (/[\\^$+?.()|{}\[\]]/.test(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  return new RegExp(`^${re}$`);
}
