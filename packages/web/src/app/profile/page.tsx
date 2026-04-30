"use client";
import { useState } from "react";

const SKILLS = [
  "solidity", "frontend", "backend", "devops",
  "smart-contract-audit", "subgraph", "technical-writing",
  "ui-ux", "data-analysis", "ai-ml",
];

export default function ProfilePage() {
  const [form, setForm] = useState({
    name: "",
    walletAddress: "",
    telegram: "",
    skills: [] as string[],
  });
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  function toggleSkill(skill: string) {
    setForm((f) => ({
      ...f,
      skills: f.skills.includes(skill)
        ? f.skills.filter((s) => s !== skill)
        : [...f.skills, skill],
    }));
  }

  async function handleSubmit() {
    if (!form.name || !form.walletAddress || form.skills.length === 0) {
      setMessage("Fill in all required fields.");
      setStatus("error");
      return;
    }
    setStatus("loading");
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setStatus("success");
      setMessage("Profile saved successfully.");
    } catch (e: any) {
      setStatus("error");
      setMessage(e.message);
    }
  }

  return (
    <div className="max-w-xl flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold text-white">your profile</h1>
        <p className="text-neutral-500 text-sm mt-1">
          This syncs with your CLI profile.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {[
          { label: "name / handle *", key: "name", placeholder: "vibe_coder_42" },
          { label: "wallet address *", key: "walletAddress", placeholder: "0x..." },
          { label: "telegram", key: "telegram", placeholder: "@yourhandle" },
        ].map((f) => (
          <div key={f.key} className="flex flex-col gap-1">
            <label className="text-xs text-neutral-500 uppercase tracking-widest">
              {f.label}
            </label>
            <input
              type="text"
              placeholder={f.placeholder}
              value={(form as any)[f.key]}
              onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
              className="bg-neutral-900 border border-neutral-700 focus:border-green-500 text-neutral-200 px-4 py-2 text-sm focus:outline-none"
            />
          </div>
        ))}

        <div className="flex flex-col gap-2">
          <label className="text-xs text-neutral-500 uppercase tracking-widest">
            skills *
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

      {message && (
        <div
          className={`text-sm px-4 py-3 border ${
            status === "error"
              ? "border-red-500/30 text-red-400 bg-red-500/10"
              : "border-green-500/30 text-green-400 bg-green-500/10"
          }`}
        >
          {message}
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={status === "loading"}
        className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-6 py-3 text-sm transition-colors self-start"
      >
        {status === "loading" ? "saving..." : "save profile →"}
      </button>
    </div>
  );
}
