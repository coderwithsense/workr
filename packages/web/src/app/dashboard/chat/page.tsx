"use client";

import { useEffect, useRef, useState } from "react";

/* ─────────────────────────  types  ───────────────────────── */

type Role = "agent" | "user";

type Message = {
  id: string;
  role: Role;
  text: string;
  // optional rich content — quick-reply chips
  chips?: string[];
};

type Draft = {
  title: string;
  description: string;
  skills: string[];
  reward: string;
  deadline: string;
  clientName: string;
  clientWallet: string;
};

type Step =
  | "intent"
  | "title"
  | "skills"
  | "reward"
  | "deadline"
  | "clientName"
  | "clientWallet"
  | "review"
  | "posting"
  | "done"
  | "error";

const SKILL_VOCAB = [
  "solidity",
  "frontend",
  "backend",
  "devops",
  "smart-contract-audit",
  "subgraph",
  "technical-writing",
  "ui-ux",
  "data-analysis",
  "ai-ml",
];

const EMPTY_DRAFT: Draft = {
  title: "",
  description: "",
  skills: [],
  reward: "",
  deadline: "",
  clientName: "",
  clientWallet: "",
};

/* ─────────────────────────  page  ───────────────────────── */

export default function ChatJobPage() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "m0",
      role: "agent",
      text:
        "hi — i'm the workr agent. tell me in plain english what you need built and what your budget is. i'll handle the rest.",
      chips: [
        "i need a landing page, budget 1 0G",
        "audit my staking contract, 500 0G",
        "build a subgraph for my NFT market",
      ],
    },
  ]);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [step, setStep] = useState<Step>("intent");
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [postedId, setPostedId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string>("");

  useEffect(() => {
    setSessionId(Math.random().toString(36).slice(2, 8));
  }, []);

  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollerRef.current?.scrollTo({
      top: scrollerRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, step]);

  /* ───── helpers ───── */

  function pushAgent(text: string, chips?: string[]) {
    setMessages((m) => [
      ...m,
      { id: crypto.randomUUID(), role: "agent", text, chips },
    ]);
  }
  function pushUser(text: string) {
    setMessages((m) => [
      ...m,
      { id: crypto.randomUUID(), role: "user", text },
    ]);
  }

  function nextMissingStep(d: Draft): Step {
    if (!d.title) return "title";
    if (!d.skills.length) return "skills";
    if (!d.reward) return "reward";
    if (!d.deadline) return "deadline";
    if (!d.clientName) return "clientName";
    if (!d.clientWallet) return "clientWallet";
    return "review";
  }

  function askFor(s: Step, d: Draft) {
    switch (s) {
      case "title":
        pushAgent(
          "got it. what should i title this job? a short headline a worker would scan.",
          suggestTitles(d.description),
        );
        return;
      case "skills":
        pushAgent(
          "which skills should the worker have? tap any that fit, or type your own (comma-separated).",
          SKILL_VOCAB,
        );
        return;
      case "reward":
        pushAgent(
          "how many 0G tokens are you locking in escrow? (just the number)",
          ["100", "250", "500", "1000"],
        );
        return;
      case "deadline":
        pushAgent("by when does this need to ship?", [
          "in 2 days",
          "in 5 days",
          "in 1 week",
          "in 2 weeks",
        ]);
        return;
      case "clientName":
        pushAgent(
          "what name or handle should we show on the listing? (e.g. your protocol name)",
        );
        return;
      case "clientWallet":
        pushAgent("paste your wallet address — that's where refunds go if the job is cancelled.");
        return;
      case "review":
        pushAgent(
          "great — here's the spec i've got. review it on the right and hit post when it looks right. want to tweak anything?",
        );
        return;
    }
  }

  function applyAndAdvance(updates: Partial<Draft>) {
    const next = { ...draft, ...updates };
    setDraft(next);
    const nextStep = nextMissingStep(next);
    setStep(nextStep);
    askFor(nextStep, next);
  }

  /* ───── send handler ───── */

  function handleSend(raw: string) {
    const text = raw.trim();
    if (!text) return;
    setInput("");
    pushUser(text);

    // step machine
    if (step === "intent") {
      const parsed = parseIntent(text);
      const desc = text;
      const updates: Partial<Draft> = { description: desc, ...parsed };

      // acknowledge what we caught
      const caught: string[] = [];
      if (parsed.reward) caught.push(`budget: ${parsed.reward} 0G`);
      if (parsed.skills?.length) caught.push(`skills: ${parsed.skills.join(", ")}`);
      if (parsed.deadline) caught.push(`deadline: ${humanDate(parsed.deadline)}`);

      const ack =
        caught.length > 0
          ? `nice — i picked up ${caught.join(" · ")}. let me ask a few quick things.`
          : "got it. let me ask a few quick things to firm this up.";
      pushAgent(ack);

      applyAndAdvance(updates);
      return;
    }

    if (step === "title") {
      applyAndAdvance({ title: text });
      return;
    }

    if (step === "skills") {
      const skills = text
        .split(/[,\n]/)
        .map((s) => s.trim().toLowerCase().replace(/^#/, ""))
        .filter(Boolean);
      if (!skills.length) {
        pushAgent("pick at least one skill so we can match the right human.");
        return;
      }
      applyAndAdvance({ skills });
      return;
    }

    if (step === "reward") {
      const n = parseRewardLoose(text);
      if (!n) {
        pushAgent("i need a number for the budget — e.g. 250 or '1 0G'.");
        return;
      }
      applyAndAdvance({ reward: String(n) });
      return;
    }

    if (step === "deadline") {
      const iso = parseDeadline(text);
      if (!iso) {
        pushAgent(
          "couldn't read that as a date. try something like 'in 5 days' or '2026-05-12'.",
        );
        return;
      }
      applyAndAdvance({ deadline: iso });
      return;
    }

    if (step === "clientName") {
      applyAndAdvance({ clientName: text });
      return;
    }

    if (step === "clientWallet") {
      if (!/^0x[0-9a-fA-F]{4,}$/.test(text)) {
        pushAgent("that doesn't look like a wallet address. it should start with 0x.");
        return;
      }
      applyAndAdvance({ clientWallet: text });
      return;
    }

    if (step === "review") {
      // free-form edit attempts during review — try to detect what they want to change
      const parsed = parseIntent(text);
      const updates: Partial<Draft> = {};
      if (parsed.reward) updates.reward = parsed.reward;
      if (parsed.skills?.length) updates.skills = parsed.skills;
      if (parsed.deadline) updates.deadline = parsed.deadline;
      if (Object.keys(updates).length) {
        setDraft((d) => ({ ...d, ...updates }));
        pushAgent("updated. anything else, or ready to post?");
      } else {
        pushAgent(
          "you can tweak fields directly on the right, or tell me what to change. otherwise hit post job.",
        );
      }
    }
  }

  /* ───── post ───── */

  async function handlePost() {
    setStep("posting");
    setError(null);
    pushAgent("locking tokens & posting to the queue…");
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to post");
      setPostedId(data.job?.id ?? null);
      setStep("done");
      pushAgent(
        `✓ job posted as ${data.job?.id}. workers can now pick it up via the cli.`,
      );
    } catch (e: any) {
      setStep("review");
      setError(e.message);
      pushAgent("something went wrong posting. try again?");
    }
  }

  function reset() {
    setMessages([
      {
        id: "m0",
        role: "agent",
        text: "fresh slate. what do you need built?",
      },
    ]);
    setDraft(EMPTY_DRAFT);
    setStep("intent");
    setError(null);
    setPostedId(null);
  }

  /* ─────────────────────────  render  ───────────────────────── */

  return (
    <div className="flex flex-col gap-6 -mt-4">
      {/* header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] tracking-[0.25em] uppercase text-green-400 mb-1">
            // post a job
          </div>
          <h1 className="text-2xl font-bold text-white">chat with the workr agent</h1>
          <p className="text-neutral-500 text-sm mt-1">
            describe the work in plain english. the agent fills the spec and posts it on-chain.
          </p>
        </div>
        <a
          href="/dashboard"
          className="text-xs text-neutral-500 hover:text-green-400 border border-neutral-800 hover:border-green-500 px-3 py-2 transition-colors"
        >
          use form instead →
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr,340px] gap-6">
        {/* ── chat column ── */}
        <div className="border border-neutral-800 bg-neutral-900/40 flex flex-col h-[640px]">
          {/* fake terminal/chat header */}
          <div className="flex items-center gap-2 px-4 py-2 border-b border-neutral-800 text-xs">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-neutral-500">workr-agent</span>
            <span className="text-neutral-700 ml-auto">
              session_{sessionId || "—"}
            </span>
          </div>

          {/* messages */}
          <div ref={scrollerRef} className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
            {messages.map((m) => (
              <Bubble
                key={m.id}
                msg={m}
                onChip={(c) => handleSend(c)}
                disabled={step === "posting" || step === "done"}
              />
            ))}
            {step === "posting" && <TypingDots />}
          </div>

          {/* input */}
          <div className="border-t border-neutral-800 p-3 flex gap-2">
            {step === "done" ? (
              <button
                onClick={reset}
                className="bg-green-500 hover:bg-green-400 text-black font-bold px-4 py-2 text-sm transition-colors"
              >
                post another job →
              </button>
            ) : (
              <>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend(input);
                    }
                  }}
                  placeholder={placeholderFor(step)}
                  disabled={step === "posting"}
                  className="flex-1 bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-4 py-2 text-sm focus:outline-none disabled:opacity-50"
                />
                <button
                  onClick={() => handleSend(input)}
                  disabled={!input.trim() || step === "posting"}
                  className="bg-green-500 hover:bg-green-400 disabled:opacity-30 text-black font-bold px-4 py-2 text-sm transition-colors"
                >
                  send →
                </button>
              </>
            )}
          </div>
        </div>

        {/* ── spec sidebar ── */}
        <div className="flex flex-col gap-4">
          <div className="border border-neutral-800 bg-neutral-900/40 p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] tracking-[0.25em] uppercase text-green-400">
                // job spec
              </span>
              <span
                className={`text-[10px] tracking-widest uppercase px-2 py-0.5 ${
                  step === "done"
                    ? "bg-green-500 text-black"
                    : step === "review"
                    ? "border border-green-500/50 text-green-400"
                    : "border border-neutral-700 text-neutral-500"
                }`}
              >
                {step === "done"
                  ? "posted"
                  : step === "review"
                  ? "ready"
                  : "drafting"}
              </span>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <SpecField label="title" value={draft.title} editable={step === "review"} onChange={(v) => setDraft((d) => ({ ...d, title: v }))} />
              <SpecField label="description" value={draft.description} multiline editable={step === "review"} onChange={(v) => setDraft((d) => ({ ...d, description: v }))} />
              <SpecChips
                label="skills"
                values={draft.skills}
                editable={step === "review"}
                onRemove={(s) =>
                  setDraft((d) => ({ ...d, skills: d.skills.filter((x) => x !== s) }))
                }
              />
              <SpecField label="reward (0G)" value={draft.reward} editable={step === "review"} onChange={(v) => setDraft((d) => ({ ...d, reward: v }))} />
              <SpecField
                label="deadline"
                value={draft.deadline ? humanDate(draft.deadline) : ""}
                editable={step === "review"}
                onChange={(v) => {
                  const iso = parseDeadline(v);
                  setDraft((d) => ({ ...d, deadline: iso || d.deadline }));
                }}
              />
              <SpecField label="client" value={draft.clientName} editable={step === "review"} onChange={(v) => setDraft((d) => ({ ...d, clientName: v }))} />
              <SpecField label="wallet" value={draft.clientWallet} editable={step === "review"} onChange={(v) => setDraft((d) => ({ ...d, clientWallet: v }))} />
            </div>

            {step === "review" && (
              <button
                onClick={handlePost}
                className="mt-5 w-full bg-green-500 hover:bg-green-400 text-black font-bold py-2.5 text-sm transition-colors"
              >
                post job + lock tokens →
              </button>
            )}

            {step === "done" && postedId && (
              <div className="mt-5 border border-green-500/30 bg-green-500/5 p-3 text-xs">
                <div className="text-green-400 font-bold mb-1">✓ posted</div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">job id</span>
                  <span className="text-green-400 font-mono">{postedId}</span>
                </div>
                <a
                  href="/jobs"
                  className="block mt-3 text-center text-neutral-300 hover:text-green-400 border border-neutral-700 hover:border-green-500 py-1.5"
                >
                  view all jobs →
                </a>
              </div>
            )}

            {error && (
              <div className="mt-4 text-xs px-3 py-2 border border-red-500/30 text-red-400 bg-red-500/10">
                {error}
              </div>
            )}
          </div>

          {/* tip card */}
          <div className="border border-neutral-800 bg-[#0a0a0a] p-4 text-xs text-neutral-500 leading-relaxed">
            <div className="text-neutral-300 font-bold uppercase tracking-widest text-[10px] mb-2">
              tip
            </div>
            the more specific you are, the tighter the AI&apos;s acceptance criteria. mention frameworks, files, or success metrics.
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────  sub-components  ───────────────────────── */

function Bubble({
  msg,
  onChip,
  disabled,
}: {
  msg: Message;
  onChip: (c: string) => void;
  disabled: boolean;
}) {
  const isAgent = msg.role === "agent";
  return (
    <div className={`flex gap-3 ${isAgent ? "" : "flex-row-reverse"}`}>
      <div
        className={`shrink-0 w-7 h-7 rounded-full grid place-items-center text-[9px] font-bold uppercase tracking-widest ${
          isAgent
            ? "bg-green-500/10 border border-green-500/50 text-green-400"
            : "bg-neutral-800 border border-neutral-700 text-neutral-300"
        }`}
      >
        {isAgent ? "ai" : "you"}
      </div>
      <div className={`flex flex-col gap-2 max-w-[85%] ${isAgent ? "" : "items-end"}`}>
        <div
          className={`px-4 py-2.5 text-sm leading-relaxed ${
            isAgent
              ? "bg-neutral-900 border border-neutral-800 text-neutral-200"
              : "bg-green-500/10 border border-green-500/30 text-neutral-100"
          }`}
        >
          {msg.text}
        </div>
        {msg.chips && msg.chips.length > 0 && !disabled && (
          <div className="flex flex-wrap gap-2">
            {msg.chips.map((c) => (
              <button
                key={c}
                onClick={() => onChip(c)}
                className="text-[11px] px-2.5 py-1 border border-neutral-800 text-neutral-400 hover:border-green-500 hover:text-green-400 transition-colors"
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function TypingDots() {
  return (
    <div className="flex gap-3">
      <div className="w-7 h-7 rounded-full bg-green-500/10 border border-green-500/50 grid place-items-center text-[9px] font-bold uppercase text-green-400">
        ai
      </div>
      <div className="bg-neutral-900 border border-neutral-800 px-4 py-3 flex gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-bounce" />
        <span
          className="w-1.5 h-1.5 rounded-full bg-green-400 animate-bounce"
          style={{ animationDelay: "120ms" }}
        />
        <span
          className="w-1.5 h-1.5 rounded-full bg-green-400 animate-bounce"
          style={{ animationDelay: "240ms" }}
        />
      </div>
    </div>
  );
}

function SpecField({
  label,
  value,
  multiline,
  editable,
  onChange,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  editable?: boolean;
  onChange?: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] tracking-widest uppercase text-neutral-600">{label}</span>
      {editable && onChange ? (
        multiline ? (
          <textarea
            rows={3}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-2 py-1 text-xs focus:outline-none resize-none"
          />
        ) : (
          <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-2 py-1 text-xs focus:outline-none"
          />
        )
      ) : (
        <span
          className={`text-xs ${
            value ? "text-neutral-200" : "text-neutral-700"
          } ${multiline ? "leading-relaxed" : "truncate"}`}
        >
          {value || "—"}
        </span>
      )}
    </div>
  );
}

function SpecChips({
  label,
  values,
  editable,
  onRemove,
}: {
  label: string;
  values: string[];
  editable?: boolean;
  onRemove?: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] tracking-widest uppercase text-neutral-600">{label}</span>
      {values.length === 0 ? (
        <span className="text-xs text-neutral-700">—</span>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <span
              key={v}
              className="text-[10px] px-2 py-0.5 border border-green-500/30 text-green-400 bg-green-500/5 inline-flex items-center gap-1"
            >
              #{v}
              {editable && onRemove && (
                <button
                  onClick={() => onRemove(v)}
                  className="text-neutral-500 hover:text-red-400"
                  aria-label={`remove ${v}`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────  parsing helpers  ───────────────────────── */

function parseIntent(text: string): Partial<Draft> {
  const out: Partial<Draft> = {};
  const lower = text.toLowerCase();

  // budget — accept "1 0G", "500 0g tokens", "$500", "budget of 250"
  const reward = parseRewardLoose(text);
  if (reward) out.reward = String(reward);

  // skills via keyword bag
  const map: Record<string, string[]> = {
    solidity: ["solidity", "smart contract", "smart-contract", "evm", "erc20", "erc-20", "erc721"],
    "smart-contract-audit": ["audit", "reentrancy", "vulnerability"],
    frontend: ["landing page", "ui", "react", "next.js", "nextjs", "frontend", "website"],
    "ui-ux": ["design", "ui ux", "ui/ux", "ux", "figma", "landing page"],
    backend: ["backend", "api", "server", "node", "graphql"],
    devops: ["devops", "ci/cd", "ci cd", "pipeline", "deploy", "docker", "k8s"],
    subgraph: ["subgraph", "the graph", "indexer"],
    "technical-writing": ["docs", "documentation", "tech writing", "technical writing"],
    "data-analysis": ["data analysis", "dashboard", "metrics", "analytics"],
    "ai-ml": ["ml", "machine learning", "ai model", "llm fine"],
  };
  const found = new Set<string>();
  for (const [skill, kws] of Object.entries(map)) {
    if (kws.some((k) => lower.includes(k))) found.add(skill);
  }
  if (found.size) out.skills = Array.from(found);

  // deadline phrases
  const iso = parseDeadline(text);
  if (iso) out.deadline = iso;

  return out;
}

function parseRewardLoose(text: string): number | null {
  // "1 0G", "1.5 0g", "500 tokens", "budget 250", "$500"
  const m =
    text.match(/(\d+(?:\.\d+)?)\s*0g/i) ||
    text.match(/(?:budget|reward|pay|paying|offer|offering)[^\d]{0,10}(\d+(?:\.\d+)?)/i) ||
    text.match(/\$\s*(\d+(?:\.\d+)?)/) ||
    text.match(/^\s*(\d+(?:\.\d+)?)\s*$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseDeadline(text: string): string | null {
  const lower = text.trim().toLowerCase();

  // "in N days/weeks"
  const rel = lower.match(/in\s+(\d+)\s*(day|days|week|weeks|month|months)/);
  if (rel) {
    const n = parseInt(rel[1], 10);
    const unit = rel[2];
    const days =
      unit.startsWith("week") ? n * 7 : unit.startsWith("month") ? n * 30 : n;
    return new Date(Date.now() + days * 86400_000).toISOString();
  }

  // "tomorrow"
  if (lower.includes("tomorrow")) {
    return new Date(Date.now() + 86400_000).toISOString();
  }
  // "next week"
  if (lower.includes("next week")) {
    return new Date(Date.now() + 7 * 86400_000).toISOString();
  }

  // ISO-ish date
  const iso = lower.match(/(\d{4}-\d{2}-\d{2})/);
  if (iso) {
    const d = new Date(iso[1]);
    if (!isNaN(d.getTime())) return d.toISOString();
  }

  return null;
}

function humanDate(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const now = Date.now();
  const days = Math.round((d.getTime() - now) / 86400_000);
  const fmt = d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  if (days <= 0) return fmt;
  return `${fmt} · in ${days}d`;
}

function suggestTitles(desc: string): string[] {
  if (!desc) return [];
  const lower = desc.toLowerCase();
  const out: string[] = [];
  if (lower.includes("landing")) out.push("Design a landing page");
  if (lower.includes("audit")) out.push("Audit my smart contract");
  if (lower.includes("subgraph")) out.push("Build a subgraph for my contract");
  if (lower.includes("docs") || lower.includes("documentation"))
    out.push("Write integration docs");
  return out.slice(0, 3);
}

function placeholderFor(step: Step) {
  switch (step) {
    case "intent":
      return "describe the work and budget…";
    case "title":
      return "short title…";
    case "skills":
      return "comma-separated skills…";
    case "reward":
      return "amount in 0G…";
    case "deadline":
      return "e.g. in 5 days, 2026-05-12…";
    case "clientName":
      return "your handle…";
    case "clientWallet":
      return "0x…";
    case "review":
      return "tell me what to change, or hit post →";
    default:
      return "";
  }
}

