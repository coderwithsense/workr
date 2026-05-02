"use client";
import { useEffect, useState } from "react";
import { useWallet, shortAddr } from "@/lib/wallet";
import { signWalletAction } from "@/lib/auth-client";
import { CriterionAuthor } from "@/components/test-cases/CriterionAuthor";
import type { TestCase } from "@/lib/test-cases/types";

const SKILLS = [
  "solidity", "frontend", "backend", "devops",
  "smart-contract-audit", "subgraph", "technical-writing",
  "ui-ux", "data-analysis", "ai-ml",
];

export default function DashboardPage() {
  const { address, signer, connect, ready } = useWallet();

  const [form, setForm] = useState({
    title: "",
    description: "",
    skills: [] as string[],
    reward: "",
    deadline: "",
  });
  const [profileName, setProfileName] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<any>(null);
  const [testCases, setTestCases] = useState<TestCase[]>([]);

  // Fetch profile name when wallet connects
  useEffect(() => {
    if (!address) {
      setProfileName(null);
      return;
    }
    setProfileLoading(true);
    fetch(`/api/profile?wallet=${address}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.profile?.name) {
          setProfileName(d.profile.name);
        } else {
          // Server cache empty (e.g. after restart) - try localStorage
          try {
            const raw = localStorage.getItem(`workr:profile:${address.toLowerCase()}`);
            if (raw) {
              const stashed = JSON.parse(raw);
              if (stashed.name) {
                setProfileName(stashed.name);
                // Re-seed server cache so it works for subsequent requests
                fetch("/api/profile/cache", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ profile: stashed, txHash: stashed.lastTxHash || null }),
                }).catch(() => {});
              }
            }
          } catch { /* SSR / parse error - ignore */ }
        }
      })
      .catch(() => setProfileName(null))
      .finally(() => setProfileLoading(false));
  }, [address]);

  function toggleSkill(skill: string) {
    setForm((f) => ({
      ...f,
      skills: f.skills.includes(skill)
        ? f.skills.filter((s) => s !== skill)
        : [...f.skills, skill],
    }));
  }

  async function handlePost() {
    if (testCases.length === 0) {
      setStatus("error");
      setResult({ error: "add at least one test case before posting" });
      return;
    }
    if (!address || !signer) {
      setStatus("error");
      setResult({ error: "connect your wallet to sign the job posting" });
      return;
    }
    if (!profileName) {
      setStatus("error");
      setResult({ error: "set up your profile first (go to /profile)" });
      return;
    }
    setStatus("loading");
    try {
      // Sign with wallet to prove ownership
      const proof = await signWalletAction(signer, "post-job");

      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          clientName: profileName,
          clientWallet: address,
          testCases,
          signature: proof.signature,
          signedAt: proof.signedAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setResult(data);
      setStatus("success");
    } catch (e: any) {
      setStatus("error");
      setResult({ error: e.message });
    }
  }

  const canFillTestCases = !!(form.title && form.description && form.skills.length > 0);
  const canPost = canFillTestCases && form.reward && form.deadline && address && profileName && testCases.length > 0;

  if (status === "success" && result) {
    return (
      <div className="max-w-xl flex flex-col gap-6">
        <div className="border border-green-500/30 bg-green-500/5 p-6">
          <div className="text-green-400 font-bold mb-4">&check; job posted</div>
          <div className="flex flex-col gap-2 text-sm">
            <div className="flex gap-3">
              <span className="text-neutral-500 w-24">job id</span>
              <span className="text-green-400 font-mono">{result.job?.id}</span>
            </div>
            <div className="flex gap-3">
              <span className="text-neutral-500 w-24">title</span>
              <span className="text-neutral-200">{result.job?.title}</span>
            </div>
            <div className="flex gap-3">
              <span className="text-neutral-500 w-24">reward</span>
              <span className="text-neutral-200">{result.job?.reward} 0G</span>
            </div>
            <div className="flex gap-3">
              <span className="text-neutral-500 w-24">status</span>
              <span className="text-neutral-200">{result.job?.status}</span>
            </div>
            {result.job?.testCases?.length > 0 && (
              <div className="mt-2 flex flex-col gap-1">
                <span className="text-neutral-500 text-xs uppercase tracking-widest">
                  test cases ({result.job.testCases.length})
                </span>
                {result.job.testCases.map((tc: TestCase, i: number) => (
                  <span key={tc.id} className="text-xs text-neutral-400 pl-2">
                    {i + 1}. {tc.text}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="mt-6 bg-neutral-900 p-4 text-xs text-neutral-400 font-mono">
            <div className="text-neutral-600 mb-1"># workers can now pick it up:</div>
            <div className="text-green-400">workr list</div>
            <div className="text-green-400">workr ship {result.job?.id} --url &lt;repo-link&gt;</div>
          </div>
          <a
            href="/jobs"
            className="block mt-4 text-center text-xs text-neutral-400 hover:text-green-400 border border-neutral-700 hover:border-green-500 py-2 transition-colors"
          >
            view on jobs board &rarr;
          </a>
        </div>
        <button
          onClick={() => { setStatus("idle"); setResult(null); setTestCases([]); setForm({ title: "", description: "", skills: [], reward: "", deadline: "" }); }}
          className="text-sm text-neutral-500 hover:text-neutral-300 self-start transition-colors"
        >
          &larr; post another job
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-xl flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[10px] tracking-[0.25em] uppercase text-green-400 mb-1">
            // client dashboard
          </div>
          <h1 className="text-2xl font-bold text-white">post a job</h1>
          <p className="text-neutral-500 text-sm mt-1">
            Tokens lock in escrow. AI releases them on verified delivery.
          </p>
        </div>
        <a
          href="/dashboard/chat"
          className="shrink-0 text-xs text-green-400 border border-green-500/40 hover:border-green-500 hover:bg-green-500/10 px-3 py-2 transition-colors inline-flex items-center gap-2"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
          chat with agent &rarr;
        </a>
      </div>

      {!address && ready && (
        <div className="border border-yellow-500/30 bg-yellow-500/5 p-4 flex items-center justify-between text-sm">
          <span className="text-neutral-300">connect your wallet to post a job</span>
          <button
            onClick={connect}
            className="bg-green-500 hover:bg-green-400 text-black font-bold px-4 py-1.5 text-xs"
          >
            connect
          </button>
        </div>
      )}

      {address && !profileName && !profileLoading && (
        <div className="border border-yellow-500/30 bg-yellow-500/5 p-4 flex items-center justify-between text-sm">
          <span className="text-neutral-300">set up your profile before posting</span>
          <a
            href="/profile"
            className="bg-green-500 hover:bg-green-400 text-black font-bold px-4 py-1.5 text-xs"
          >
            setup profile &rarr;
          </a>
        </div>
      )}

      {/* Identity (locked from wallet + profile) */}
      {address && (
        <div className="border border-neutral-800 bg-neutral-900/40 p-4 flex flex-col gap-2">
          <div className="text-[10px] tracking-widest uppercase text-neutral-600">posting as</div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
              <span className="text-green-400 text-sm font-bold">
                {profileLoading ? "loading..." : profileName || "unnamed"}
              </span>
            </div>
            <span className="text-neutral-700">/</span>
            <span className="text-neutral-400 text-xs font-mono">{shortAddr(address)}</span>
            <span className="ml-auto text-[10px] text-neutral-700 border border-neutral-800 px-1.5 py-0.5">locked</span>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4">
        {[
          { label: "job title *", key: "title", placeholder: "Audit my ERC-20 staking contract" },
          { label: "reward (0G tokens) *", key: "reward", placeholder: "500" },
          { label: "deadline *", key: "deadline", type: "date" },
        ].map((f) => (
          <div key={f.key} className="flex flex-col gap-1">
            <label className="text-xs text-neutral-500 uppercase tracking-widest">
              {f.label}
            </label>
            <input
              type={f.type || "text"}
              placeholder={f.placeholder}
              value={(form as any)[f.key]}
              onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
              className="bg-neutral-900 border border-neutral-700 focus:border-green-500 text-neutral-200 px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        ))}

        <div className="flex flex-col gap-1">
          <label className="text-xs text-neutral-500 uppercase tracking-widest">
            description *
          </label>
          <textarea
            rows={5}
            placeholder="Describe the work in detail. Be specific &#8212; AI will generate acceptance criteria from this."
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            className="bg-neutral-900 border border-neutral-700 focus:border-green-500 text-neutral-200 px-4 py-2 text-sm focus:outline-none resize-none"
          />
        </div>

        <div className="flex flex-col gap-2">
          <label className="text-xs text-neutral-500 uppercase tracking-widest">
            required skills *
          </label>
          <div className="flex flex-wrap gap-2">
            {SKILLS.map((s) => (
              <button
                key={s}
                onClick={() => toggleSkill(s)}
                className={`text-xs px-3 py-1 border transition-colors ${
                  form.skills.includes(s)
                    ? "border-green-500 text-green-400 bg-green-500/10"
                    : "border-neutral-700 text-neutral-500 hover:border-neutral-500"
                }`}
              >
                #{s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* test cases \u2014 show once basic spec is in so the AI suggester has context */}
      <div className={canFillTestCases ? "" : "opacity-50 pointer-events-none"}>
        {!canFillTestCases && (
          <div className="text-[11px] text-neutral-700 mb-2">
            fill in title, description, and skills above to start adding test cases
          </div>
        )}
        <CriterionAuthor
          testCases={testCases}
          onChange={setTestCases}
          jobContext={{
            title: form.title,
            description: form.description,
            skills: form.skills,
          }}
        />
      </div>

      {status === "error" && result?.error && (
        <div className="text-sm px-4 py-3 border border-red-500/30 text-red-400 bg-red-500/10">
          {result.error}
        </div>
      )}

      <button
        onClick={handlePost}
        disabled={status === "loading" || !canPost}
        className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-6 py-3 text-sm transition-colors self-start"
      >
        {status === "loading"
          ? "posting..."
          : testCases.length === 0
          ? "add a test case to enable posting"
          : `post job with ${testCases.length} test case${testCases.length === 1 ? "" : "s"} \u2192`}
      </button>

      {!canPost && status === "idle" && (
        <div className="text-xs text-neutral-700">
          fill in all required fields (*) and at least one test case
        </div>
      )}
    </div>
  );
}
