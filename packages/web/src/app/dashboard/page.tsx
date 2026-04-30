"use client";
import { useState } from "react";

const SKILLS = [
  "solidity", "frontend", "backend", "devops",
  "smart-contract-audit", "subgraph", "technical-writing",
  "ui-ux", "data-analysis", "ai-ml",
];

export default function DashboardPage() {
  const [form, setForm] = useState({
    title: "",
    description: "",
    skills: [] as string[],
    reward: "",
    deadline: "",
    clientName: "",
    clientWallet: "",
  });
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<any>(null);

  function toggleSkill(skill: string) {
    setForm((f) => ({
      ...f,
      skills: f.skills.includes(skill)
        ? f.skills.filter((s) => s !== skill)
        : [...f.skills, skill],
    }));
  }

  async function handlePost() {
    setStatus("loading");
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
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

  if (status === "success" && result) {
    return (
      <div className="max-w-xl flex flex-col gap-6">
        <div className="border border-green-500/30 bg-green-500/5 p-6">
          <div className="text-green-400 font-bold mb-4">✓ job posted</div>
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
          </div>
          <div className="mt-6 bg-neutral-900 p-4 text-xs text-neutral-400 font-mono">
            <div className="text-neutral-600 mb-1"># workers can now apply via CLI:</div>
            <div className="text-green-400">workr list</div>
            <div className="text-green-400">workr ship {result.job?.id} --url &lt;repo-link&gt;</div>
          </div>
        </div>
        <button
          onClick={() => { setStatus("idle"); setResult(null); setForm({ title: "", description: "", skills: [], reward: "", deadline: "", clientName: "", clientWallet: "" }); }}
          className="text-sm text-neutral-500 hover:text-neutral-300 self-start transition-colors"
        >
          ← post another job
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-xl flex flex-col gap-8">
      <div className="flex items-start justify-between gap-4">
        <div>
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
          chat with agent →
        </a>
      </div>

      <div className="flex flex-col gap-4">
        {[
          { label: "job title *", key: "title", placeholder: "Audit my ERC-20 staking contract" },
          { label: "your name *", key: "clientName", placeholder: "anon_protocol" },
          { label: "your wallet *", key: "clientWallet", placeholder: "0x..." },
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
            placeholder="Describe the work in detail. Be specific — AI will generate acceptance criteria from this."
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

      {status === "error" && result?.error && (
        <div className="text-sm px-4 py-3 border border-red-500/30 text-red-400 bg-red-500/10">
          {result.error}
        </div>
      )}

      <button
        onClick={handlePost}
        disabled={status === "loading"}
        className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-6 py-3 text-sm transition-colors self-start"
      >
        {status === "loading" ? "posting..." : "post job + lock tokens →"}
      </button>
    </div>
  );
}
