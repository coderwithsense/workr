"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet, shortAddr } from "@/lib/wallet";
import {
  createBroker,
  chat,
  getSavedProvider,
  type ChatMessage as OgMsg,
} from "@/lib/og/broker-client";
import { POSTING_AGENT_SYSTEM } from "@/lib/og/prompts";

type Role = "agent" | "user";
type Msg = { id: string; role: Role; text: string; chips?: string[] };

type Draft = {
  title: string;
  description: string;
  skills: string[];
  reward: string;
  deadline: string;
  clientName: string;
  clientWallet: string;
};

const EMPTY: Draft = {
  title: "",
  description: "",
  skills: [],
  reward: "",
  deadline: "",
  clientName: "",
  clientWallet: "",
};

export default function ChatJobPage() {
  const { address, signer, connect, ready } = useWallet();

  const [broker, setBroker] = useState<any>(null);
  const [providerAddr, setProviderAddr] = useState<string | null>(null);

  const [messages, setMessages] = useState<Msg[]>([
    {
      id: "m0",
      role: "agent",
      text: "hi — i'm the workr agent. tell me in plain english what you need built and what your budget is.",
      chips: [
        "i need a landing page, budget 1 0G",
        "audit my staking contract, 500 0G",
        "build a subgraph for my NFT market",
      ],
    },
  ]);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postedId, setPostedId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const scrollerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollerRef.current?.scrollTo({
      top: scrollerRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy]);

  // Build broker once we have a signer; pull saved provider.
  useEffect(() => {
    setProviderAddr(getSavedProvider());
  }, []);

  useEffect(() => {
    if (!signer) {
      setBroker(null);
      return;
    }
    let cancelled = false;
    createBroker(signer)
      .then((b) => {
        if (!cancelled) setBroker(b);
      })
      .catch((e: any) => setErr(e.message));
    return () => {
      cancelled = true;
    };
  }, [signer]);

  /* ── helpers ── */

  const ready_to_chat = !!broker && !!providerAddr;

  function pushMsg(role: Role, text: string, chips?: string[]) {
    setMessages((m) => [...m, { id: crypto.randomUUID(), role, text, chips }]);
  }

  function isReady(d: Draft) {
    return (
      !!d.title &&
      !!d.description &&
      d.skills.length > 0 &&
      !!d.reward &&
      !!d.deadline &&
      !!d.clientName &&
      /^0x[0-9a-fA-F]{4,}$/.test(d.clientWallet)
    );
  }

  async function turn(userText: string) {
    if (!broker || !providerAddr) return;
    setErr(null);
    setBusy(true);

    // Pre-fill clientWallet from connected wallet if user didn't say one yet
    const seedDraft: Draft = {
      ...draft,
      clientWallet: draft.clientWallet || (address ?? ""),
    };

    const history: OgMsg[] = messages
      .filter((m) => m.role !== "agent" || m.id !== "m0") // skip the seed greeting
      .map((m) => ({
        role: m.role === "agent" ? "assistant" : "user",
        content: m.text,
      }));

    const messagesToSend: OgMsg[] = [
      { role: "system", content: POSTING_AGENT_SYSTEM },
      { role: "system", content: `Current draft: ${JSON.stringify(seedDraft)}` },
      ...history,
      { role: "user", content: userText },
    ];

    try {
      const { content } = await chat(broker, providerAddr, messagesToSend, {
        jsonMode: true,
        temperature: 0.2,
        max_tokens: 600,
      });
      let parsed: any = {};
      try {
        parsed = JSON.parse(content);
      } catch {
        parsed = { reply: "sorry, can you say that again?", patch: {}, ready: false };
      }
      const patch: Partial<Draft> = parsed.patch ?? {};
      const next: Draft = { ...seedDraft, ...patch };
      setDraft(next);
      pushMsg("agent", parsed.reply ?? "", parsed.chips);
    } catch (e: any) {
      setErr(e.message);
      pushMsg("agent", "couldn't reach the inference provider. check /profile.");
    } finally {
      setBusy(false);
    }
  }

  function handleSend(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    pushMsg("user", t);
    void turn(t);
  }

  async function handlePost() {
    setPosting(true);
    setErr(null);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to post");
      setPostedId(data.job?.id ?? null);
      pushMsg(
        "agent",
        `✓ job posted as ${data.job?.id}. workers can pick it up via the cli.`,
      );
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setPosting(false);
    }
  }

  function reset() {
    setMessages([
      { id: "m0", role: "agent", text: "fresh slate. what do you need built?" },
    ]);
    setDraft(EMPTY);
    setPostedId(null);
    setErr(null);
  }

  /* ── render ── */

  return (
    <div className="flex flex-col gap-6 -mt-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-[10px] tracking-[0.25em] uppercase text-green-400 mb-1">
            // post a job
          </div>
          <h1 className="text-2xl font-bold text-white">chat with the workr agent</h1>
          <p className="text-neutral-500 text-sm mt-1">
            describe the work in plain english. paid by your wallet via 0G compute.
          </p>
        </div>
        <a
          href="/dashboard"
          className="text-xs text-neutral-500 hover:text-green-400 border border-neutral-800 hover:border-green-500 px-3 py-2 transition-colors"
        >
          use form instead →
        </a>
      </div>

      {/* setup gate */}
      {ready && !address && (
        <SetupGate>
          <p>connect your wallet to start. inference is paid per call from your wallet.</p>
          <button
            onClick={connect}
            className="bg-green-500 hover:bg-green-400 text-black font-bold px-5 py-2 text-sm self-start"
          >
            connect wallet →
          </button>
        </SetupGate>
      )}
      {ready && address && !providerAddr && (
        <SetupGate>
          <p>
            you haven&apos;t picked a 0G compute provider yet. set one up on your{" "}
            <a className="text-green-400 underline" href="/profile">
              profile
            </a>
            .
          </p>
        </SetupGate>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr,340px] gap-6">
        {/* ── chat column ── */}
        <div className="border border-neutral-800 bg-neutral-900/40 flex flex-col h-[640px]">
          <div className="flex items-center gap-2 px-4 py-2 border-b border-neutral-800 text-xs">
            <span
              className={`w-2 h-2 rounded-full ${
                ready_to_chat ? "bg-green-400 animate-pulse" : "bg-neutral-700"
              }`}
            />
            <span className="text-neutral-500">workr-agent</span>
            <span className="text-neutral-700 ml-auto">
              {address ? shortAddr(address) : "no wallet"}
              {providerAddr ? ` · ${shortAddr(providerAddr)}` : ""}
            </span>
          </div>

          <div ref={scrollerRef} className="flex-1 overflow-y-auto p-5 flex flex-col gap-4">
            {messages.map((m) => (
              <Bubble
                key={m.id}
                msg={m}
                onChip={(c) => handleSend(c)}
                disabled={busy || !ready_to_chat}
              />
            ))}
            {busy && <TypingDots />}
          </div>

          <div className="border-t border-neutral-800 p-3 flex gap-2">
            {postedId ? (
              <button
                onClick={reset}
                className="bg-green-500 hover:bg-green-400 text-black font-bold px-4 py-2 text-sm"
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
                  placeholder={
                    ready_to_chat ? "describe the work…" : "set up inference on /profile first"
                  }
                  disabled={busy || !ready_to_chat}
                  className="flex-1 bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-4 py-2 text-sm focus:outline-none disabled:opacity-50"
                />
                <button
                  onClick={() => handleSend(input)}
                  disabled={!input.trim() || busy || !ready_to_chat}
                  className="bg-green-500 hover:bg-green-400 disabled:opacity-30 text-black font-bold px-4 py-2 text-sm"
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
                  postedId
                    ? "bg-green-500 text-black"
                    : isReady(draft)
                    ? "border border-green-500/50 text-green-400"
                    : "border border-neutral-700 text-neutral-500"
                }`}
              >
                {postedId ? "posted" : isReady(draft) ? "ready" : "drafting"}
              </span>
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <Field label="title" value={draft.title} editable={isReady(draft) && !postedId} onChange={(v) => setDraft((d) => ({ ...d, title: v }))} />
              <Field label="description" value={draft.description} multiline editable={isReady(draft) && !postedId} onChange={(v) => setDraft((d) => ({ ...d, description: v }))} />
              <Chips
                label="skills"
                values={draft.skills}
                editable={isReady(draft) && !postedId}
                onRemove={(s) => setDraft((d) => ({ ...d, skills: d.skills.filter((x) => x !== s) }))}
              />
              <Field label="reward (0G)" value={draft.reward} editable={isReady(draft) && !postedId} onChange={(v) => setDraft((d) => ({ ...d, reward: v }))} />
              <Field label="deadline" value={draft.deadline} editable={isReady(draft) && !postedId} onChange={(v) => setDraft((d) => ({ ...d, deadline: v }))} />
              <Field label="client" value={draft.clientName} editable={isReady(draft) && !postedId} onChange={(v) => setDraft((d) => ({ ...d, clientName: v }))} />
              <Field label="wallet" value={draft.clientWallet} editable={isReady(draft) && !postedId} onChange={(v) => setDraft((d) => ({ ...d, clientWallet: v }))} />
            </div>

            {isReady(draft) && !postedId && (
              <button
                onClick={handlePost}
                disabled={posting}
                className="mt-5 w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold py-2.5 text-sm"
              >
                {posting ? "posting…" : "post job + lock tokens →"}
              </button>
            )}

            {postedId && (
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

            {err && (
              <div className="mt-4 text-xs px-3 py-2 border border-red-500/30 text-red-400 bg-red-500/10">
                {err}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────  sub-components  ───────────────────────── */

function SetupGate({ children }: { children: React.ReactNode }) {
  return (
    <div className="border border-green-500/30 bg-green-500/5 p-4 text-sm text-neutral-200 flex flex-col gap-3">
      {children}
    </div>
  );
}

function Bubble({
  msg,
  onChip,
  disabled,
}: {
  msg: Msg;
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
          className={`px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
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
        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-bounce" style={{ animationDelay: "120ms" }} />
        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-bounce" style={{ animationDelay: "240ms" }} />
      </div>
    </div>
  );
}

function Field({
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
        <span className={`text-xs ${value ? "text-neutral-200" : "text-neutral-700"} ${multiline ? "leading-relaxed" : "truncate"}`}>
          {value || "—"}
        </span>
      )}
    </div>
  );
}

function Chips({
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
