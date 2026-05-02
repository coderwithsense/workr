"use client";

import { useEffect, useRef, useState } from "react";
import { useWallet, shortAddr } from "@/lib/wallet";
import {
  createBroker,
  chat,
  getSavedProvider,
  type ChatMessage as OgMsg,
} from "@/lib/og/broker-client";
import { signWalletAction } from "@/lib/auth-client";
import { POSTING_AGENT_SYSTEM } from "@/lib/og/prompts";
import { CriterionAuthor } from "@/components/test-cases/CriterionAuthor";
import type { TestCase } from "@/lib/test-cases/types";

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

const GREETING_CHIPS = [
  "audit my staking contract, 500 0G",
  "build a landing page, 200 0G",
  "write docs for my protocol",
  "deploy a subgraph for NFTs",
];

export default function ChatJobPage() {
  const { address, signer, connect, ready } = useWallet();

  const [broker, setBroker] = useState<any>(null);
  const [providerAddr, setProviderAddr] = useState<string | null>(null);
  const [profileName, setProfileName] = useState<string | null>(null);

  const [messages, setMessages] = useState<Msg[]>([
    {
      id: "m0",
      role: "agent",
      text: "hey! i'm the workr agent. tell me what you need built and your budget, and i'll turn it into a job spec.\n\ntry one of these or just describe your project:",
      chips: GREETING_CHIPS,
    },
  ]);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [posting, setPosting] = useState(false);
  const [postedId, setPostedId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [testCases, setTestCases] = useState<TestCase[]>([]);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollerRef.current?.scrollTo({
      top: scrollerRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy]);

  // Auto-focus input after agent replies
  useEffect(() => {
    if (!busy && inputRef.current) inputRef.current.focus();
  }, [busy]);

  // Build broker once we have a signer; pull saved provider.
  useEffect(() => {
    setProviderAddr(getSavedProvider());
  }, []);

  // Fetch profile name when wallet connects
  useEffect(() => {
    if (!address) {
      setProfileName(null);
      return;
    }
    fetch(`/api/profile?wallet=${address}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.profile?.name) {
          setProfileName(d.profile.name);
        } else {
          try {
            const raw = localStorage.getItem(`workr:profile:${address.toLowerCase()}`);
            if (raw) {
              const stashed = JSON.parse(raw);
              if (stashed.name) {
                setProfileName(stashed.name);
                fetch("/api/profile/cache", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ profile: stashed, txHash: stashed.lastTxHash || null }),
                }).catch(() => {});
              }
            }
          } catch { /* ignore */ }
        }
      })
      .catch(() => setProfileName(null));
  }, [address]);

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
      .catch((e: any) => {
        // Don't show raw blockchain errors - translate to user-friendly messages
        const msg = e.message || "";
        if (msg.includes("Sub-account not found") || msg.includes("transfer-fund")) {
          setErr("inference_not_funded");
        } else if (msg.includes("provider") || msg.includes("ledger")) {
          setErr("inference_setup_needed");
        } else {
          setErr(msg);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [signer]);

  /* helpers */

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

  /** Count how many fields are filled */
  function filledCount(d: Draft): number {
    let c = 0;
    if (d.title) c++;
    if (d.description) c++;
    if (d.skills.length > 0) c++;
    if (d.reward) c++;
    if (d.deadline) c++;
    if (d.clientName) c++;
    if (/^0x[0-9a-fA-F]{4,}$/.test(d.clientWallet)) c++;
    return c;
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
      { role: "system", content: `Current draft state: ${JSON.stringify(seedDraft)}\nConnected wallet: ${address || "none"}\nFields filled: ${filledCount(seedDraft)}/7` },
      ...history,
      { role: "user", content: userText },
    ];

    try {
      const { content } = await chat(broker, providerAddr, messagesToSend, {
        jsonMode: true,
        temperature: 0.2,
        max_tokens: 600,
      });
      let parsed: any = null;
      try {
        parsed = JSON.parse(content);
      } catch {
        // Try to extract JSON from markdown fences
        const match = content.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) {
          try { parsed = JSON.parse(match[1]); } catch { /* fall through */ }
        }
      }

      // Guard: JSON.parse("null") returns null, and bad models may return
      // non-object values. Normalize to a safe object.
      if (!parsed || typeof parsed !== "object") {
        parsed = {
          reply: content || "hmm, let me try again. could you rephrase that?",
          patch: {},
          ready: false,
          chips: ["start over"],
        };
      }

      const patch: Partial<Draft> = parsed.patch ?? {};
      const next: Draft = { ...seedDraft, ...patch };
      setDraft(next);

      // Guard against empty reply
      const replyText = (parsed.reply ?? "").trim()
        || "got it, updating the spec. anything else you'd like to change?";

      // Build contextual chips if the model didn't provide good ones
      let chips = parsed.chips;
      if (!chips || chips.length === 0) {
        chips = getContextualChips(next, parsed.ready);
      }

      pushMsg("agent", replyText, chips);
    } catch (e: any) {
      const msg = e.message || "";
      if (msg.includes("Sub-account") || msg.includes("transfer-fund") || msg.includes("unsettled")) {
        setErr("inference_not_funded");
        pushMsg("agent", "your inference account isn't funded yet. head to your profile page and complete the inference setup (deposit funds + select a provider) first.", ["go to profile", "try again"]);
      } else if (msg.includes("provider") || msg.includes("No provider")) {
        setErr("inference_setup_needed");
        pushMsg("agent", "no inference provider selected. go to your profile page and pick a provider under 'inference setup'.", ["go to profile", "try again"]);
      } else {
        setErr(msg);
        pushMsg("agent", "something went wrong with the AI. this might be a temporary issue with the inference provider.", ["go to profile", "try again"]);
      }
    } finally {
      setBusy(false);
    }
  }

  /** Generate fallback chips based on what's missing in the draft */
  function getContextualChips(d: Draft, isReady: boolean): string[] {
    if (isReady) return ["looks good, post it", "change the reward", "edit description"];
    // Only show greeting chips on the very first message, never mid-conversation
    if (!d.reward) return ["100 0G", "250 0G", "500 0G", "1000 0G"];
    if (!d.deadline) return ["3 days", "1 week", "2 weeks", "1 month"];
    if (!d.clientName) return ["use my wallet name", "skip for now"];
    return [];
  }

  function handleSend(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    pushMsg("user", t);
    // Handle meta-commands from chips
    if (t === "go to profile") {
      window.location.href = "/profile";
      return;
    }
    if (t === "start over") {
      reset();
      return;
    }
    void turn(t);
  }

  async function handlePost() {
    if (testCases.length === 0) {
      setErr("add at least one test case before posting");
      return;
    }
    if (!signer) {
      setErr("connect your wallet to sign the job posting");
      return;
    }
    setPosting(true);
    setErr(null);
    try {
      // Sign with wallet to prove ownership
      const proof = await signWalletAction(signer, "post-job");

      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...draft,
          clientName: profileName || address,
          clientWallet: address,
          testCases,
          signature: proof.signature,
          signedAt: proof.signedAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to post");
      setPostedId(data.job?.id ?? null);
      pushMsg(
        "agent",
        `job posted as ${data.job?.id}! workers can now see it on the jobs board and pick it up via the cli.\n\nnice work. want to post another one?`,
        ["post another job", "view all jobs"],
      );
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setPosting(false);
    }
  }

  function reset() {
    setMessages([
      {
        id: "m0",
        role: "agent",
        text: "fresh start! what do you need built?",
        chips: GREETING_CHIPS,
      },
    ]);
    setDraft(EMPTY);
    setPostedId(null);
    setErr(null);
    setTestCases([]);
  }

  /* progress bar */
  const progress = filledCount(draft);
  const progressPct = Math.round((progress / 7) * 100);

  /* render */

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
          use form instead &rarr;
        </a>
      </div>

      {/* setup gate */}
      {ready && !address && (
        <SetupGate>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-500/10 border border-green-500/30 grid place-items-center text-green-400 text-lg">
              &#x1f511;
            </div>
            <div>
              <p className="text-sm font-medium text-white">connect your wallet to start</p>
              <p className="text-xs text-neutral-500">inference is paid per call from your wallet</p>
            </div>
          </div>
          <button
            onClick={connect}
            className="bg-green-500 hover:bg-green-400 text-black font-bold px-5 py-2 text-sm self-start"
          >
            connect wallet &rarr;
          </button>
        </SetupGate>
      )}
      {ready && address && !providerAddr && (
        <SetupGate>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-yellow-500/10 border border-yellow-500/30 grid place-items-center text-yellow-400 text-lg">
              &#x26A0;
            </div>
            <div>
              <p className="text-sm font-medium text-white">no compute provider selected</p>
              <p className="text-xs text-neutral-500">
                set one up on your{" "}
                <a className="text-green-400 underline" href="/profile">
                  profile page
                </a>{" "}
                first
              </p>
            </div>
          </div>
        </SetupGate>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr,340px] gap-6">
        {/* chat column */}
        <div className="border border-neutral-800 bg-neutral-900/40 flex flex-col h-[640px]">
          {/* header with status */}
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-neutral-800">
            <span
              className={`w-2 h-2 rounded-full ${
                ready_to_chat ? "bg-green-400 animate-pulse" : "bg-neutral-700"
              }`}
            />
            <span className="text-xs font-medium text-neutral-300">workr-agent</span>
            <span className="text-[10px] text-neutral-700 ml-auto">
              {address ? shortAddr(address) : "no wallet"}
              {providerAddr ? ` \u00B7 ${shortAddr(providerAddr)}` : ""}
            </span>
          </div>

          {/* messages */}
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

          {/* input area */}
          <div className="border-t border-neutral-800 p-3 flex flex-col gap-2">
            {/* progress indicator */}
            {progress > 0 && !postedId && (
              <div className="flex items-center gap-3 px-1">
                <div className="flex-1 h-1 bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-500 rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="text-[10px] text-neutral-600 shrink-0">
                  {progress}/7 fields
                </span>
              </div>
            )}

            {postedId ? (
              <div className="flex gap-2">
                <button
                  onClick={reset}
                  className="bg-green-500 hover:bg-green-400 text-black font-bold px-4 py-2 text-sm"
                >
                  post another job &rarr;
                </button>
                <a
                  href="/jobs"
                  className="border border-neutral-700 hover:border-green-500 text-neutral-300 hover:text-green-400 px-4 py-2 text-sm transition-colors"
                >
                  view all jobs
                </a>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  ref={inputRef}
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
                    ready_to_chat ? "describe what you need built..." : "set up inference on /profile first"
                  }
                  disabled={busy || !ready_to_chat}
                  className="flex-1 bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-4 py-2.5 text-sm focus:outline-none disabled:opacity-50 placeholder:text-neutral-700"
                />
                <button
                  onClick={() => handleSend(input)}
                  disabled={!input.trim() || busy || !ready_to_chat}
                  className="bg-green-500 hover:bg-green-400 disabled:opacity-30 text-black font-bold px-5 py-2.5 text-sm transition-colors"
                >
                  send &rarr;
                </button>
              </div>
            )}
          </div>
        </div>

        {/* spec sidebar */}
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
                {postedId ? "posted" : isReady(draft) ? "ready" : `${progress}/7`}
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
              <Field label="client" value={profileName || shortAddr(address)} editable={false} onChange={() => {}} />
              <Field label="wallet" value={shortAddr(address)} editable={false} onChange={() => {}} />
            </div>

            {isReady(draft) && !postedId && (
              <button
                onClick={handlePost}
                disabled={posting || testCases.length === 0}
                title={testCases.length === 0 ? "add at least one test case below" : undefined}
                className="mt-5 w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 disabled:cursor-not-allowed text-black font-bold py-2.5 text-sm transition-colors"
              >
                {posting
                  ? "posting..."
                  : testCases.length === 0
                  ? "add test cases below \u2193"
                  : `post job with ${testCases.length} test case${testCases.length === 1 ? "" : "s"} \u2192`}
              </button>
            )}

            {postedId && (
              <div className="mt-5 border border-green-500/30 bg-green-500/5 p-3 text-xs">
                <div className="text-green-400 font-bold mb-1">&check; posted</div>
                <div className="flex justify-between">
                  <span className="text-neutral-500">job id</span>
                  <span className="text-green-400 font-mono">{postedId}</span>
                </div>
                <a
                  href="/jobs"
                  className="block mt-3 text-center text-neutral-300 hover:text-green-400 border border-neutral-700 hover:border-green-500 py-1.5 transition-colors"
                >
                  view all jobs &rarr;
                </a>
              </div>
            )}

            {err && (
              <div className="mt-4 border border-red-500/30 bg-red-500/10 p-3 flex flex-col gap-2">
                {err === "inference_not_funded" ? (
                  <>
                    <div className="text-xs text-red-400 font-bold">inference not funded</div>
                    <div className="text-[11px] text-red-400/80 leading-relaxed">
                      your 0G Compute sub-account needs funds before the AI agent can respond. go to your profile and complete the inference setup.
                    </div>
                    <a href="/profile" className="text-[11px] text-green-400 hover:text-green-300 underline self-start">
                      go to profile &rarr;
                    </a>
                  </>
                ) : err === "inference_setup_needed" ? (
                  <>
                    <div className="text-xs text-red-400 font-bold">inference not configured</div>
                    <div className="text-[11px] text-red-400/80 leading-relaxed">
                      select an inference provider and fund your ledger on the profile page.
                    </div>
                    <a href="/profile" className="text-[11px] text-green-400 hover:text-green-300 underline self-start">
                      go to profile &rarr;
                    </a>
                  </>
                ) : (
                  <div className="text-xs text-red-400 break-all">{err}</div>
                )}
              </div>
            )}
          </div>

          {/* tips card */}
          {!postedId && progress < 7 && (
            <div className="border border-neutral-800 bg-neutral-900/20 p-4">
              <div className="text-[10px] tracking-[0.25em] uppercase text-neutral-600 mb-2">
                // tips
              </div>
              <ul className="text-[11px] text-neutral-500 space-y-1.5 leading-relaxed">
                <li>&bull; describe the full scope in your first message for faster results</li>
                <li>&bull; click quick replies below messages to speed things up</li>
                <li>&bull; you can edit any field in the spec panel before posting</li>
                <li>&bull; your connected wallet is auto-filled as the client wallet</li>
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* test cases authoring — appears once the spec is ready */}
      {isReady(draft) && !postedId && (
        <div className="border border-neutral-800 bg-neutral-900/40 p-5">
          <CriterionAuthor
            testCases={testCases}
            onChange={setTestCases}
            jobContext={{
              title: draft.title,
              description: draft.description,
              skills: draft.skills,
            }}
          />
        </div>
      )}
    </div>
  );
}

/* sub-components */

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
          <div className="flex flex-wrap gap-1.5">
            {msg.chips.map((c) => (
              <button
                key={c}
                onClick={() => onChip(c)}
                className="text-[11px] px-3 py-1.5 border border-neutral-800 text-neutral-400 hover:border-green-500 hover:text-green-400 hover:bg-green-500/5 transition-all duration-150 rounded-sm"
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
      <div className="bg-neutral-900 border border-neutral-800 px-4 py-3 flex items-center gap-1.5">
        <span className="text-[10px] text-neutral-600 mr-1">thinking</span>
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
          {value || "\u2014"}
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
        <span className="text-xs text-neutral-700">&mdash;</span>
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
                  &times;
                </button>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
