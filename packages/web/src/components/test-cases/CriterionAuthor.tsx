"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CriterionCard } from "./CriterionCard";
import { CommonChecksSidebar } from "./CommonChecksSidebar";
import { newTestCaseId, withId } from "@/lib/test-cases/validate";
import type { ClassifyResult, TestCase } from "@/lib/test-cases/types";

type PendingItem = {
  uid: string;
  state: "pending" | "rejected";
  text: string;
  reason?: string;
  suggestions?: string[];
};

type Props = {
  testCases: TestCase[];
  onChange: (next: TestCase[]) => void;
  jobContext?: { title?: string; description?: string; skills?: string[] };
  /** Min number of accepted cases needed before posting. */
  minRequired?: number;
  /** Max accepted cases allowed (we cap to keep verification cheap). */
  max?: number;
};

const DEFAULT_MAX = 10;

export function CriterionAuthor({
  testCases,
  onChange,
  jobContext,
  minRequired = 1,
  max = DEFAULT_MAX,
}: Props) {
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<PendingItem[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Refs hold the most-recent props/state so classify() never needs to be
  // re-memoized on every parent render (jobContext is a fresh object literal
  // each time, which would otherwise blow the useCallback cache).
  const testCasesRef = useRef(testCases);
  const onChangeRef = useRef(onChange);
  const jobContextRef = useRef(jobContext);
  useEffect(() => {
    testCasesRef.current = testCases;
    onChangeRef.current = onChange;
    jobContextRef.current = jobContext;
  });

  // Dedup guard: the set of uids currently in flight, AND the set of texts
  // currently in flight (so the same prompt can't fire twice concurrently
  // even with a different uid — guards against double-clicks and StrictMode).
  const inflightUids = useRef<Set<string>>(new Set());
  const inflightTexts = useRef<Set<string>>(new Set());

  const accepted = testCases.length;
  const canAddMore = accepted + pending.filter((p) => p.state === "pending").length < max;

  const classify = useCallback(async (text: string, uid: string) => {
    if (inflightUids.current.has(uid)) return;
    if (inflightTexts.current.has(text)) {
      // Same text is already classifying under another uid — drop this card.
      setPending((p) => p.filter((x) => x.uid !== uid));
      return;
    }
    inflightUids.current.add(uid);
    inflightTexts.current.add(text);

    try {
      const res = await fetch("/api/jobs/classify-criterion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, jobContext: jobContextRef.current }),
      });
      const data: ClassifyResult & { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error ?? "classify failed");

      if (data.ok) {
        const tc: TestCase = withId(data.testCase, newTestCaseId());
        onChangeRef.current([...testCasesRef.current, tc]);
        setPending((p) => p.filter((x) => x.uid !== uid));
      } else {
        setPending((p) =>
          p.map((x) =>
            x.uid === uid
              ? {
                  ...x,
                  state: "rejected" as const,
                  reason: data.reason,
                  suggestions: data.suggestions,
                }
              : x,
          ),
        );
      }
    } catch (e: any) {
      setErr(e.message);
      setPending((p) => p.filter((x) => x.uid !== uid));
    } finally {
      inflightUids.current.delete(uid);
      inflightTexts.current.delete(text);
    }
  }, []);

  function submitText(raw: string) {
    setErr(null);
    const lines = raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    // Drop duplicates of text that is already accepted, already pending,
    // or already in flight under a different uid.
    const acceptedTexts = new Set(testCasesRef.current.map((tc) => tc.text.toLowerCase()));
    const pendingTexts = new Set(pending.map((p) => p.text.toLowerCase()));
    const seen = new Set<string>();
    const fresh = lines.filter((t) => {
      const key = t.toLowerCase();
      if (seen.has(key) || acceptedTexts.has(key) || pendingTexts.has(key)) return false;
      if (inflightTexts.current.has(t)) return false;
      seen.add(key);
      return true;
    });

    if (fresh.length === 0) {
      if (lines.length > 0) setErr("already added (or in flight)");
      return;
    }

    const room = max - accepted - pending.filter((p) => p.state === "pending").length;
    if (room <= 0) {
      setErr(`max ${max} test cases reached`);
      return;
    }

    const toClassify = fresh.slice(0, room);
    const newPending: PendingItem[] = toClassify.map((text) => ({
      uid: crypto.randomUUID(),
      state: "pending",
      text,
    }));
    setPending((p) => [...p, ...newPending]);
    for (const item of newPending) void classify(item.text, item.uid);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (input.trim()) {
        submitText(input);
        setInput("");
      }
    }
  }

  function removeAccepted(id: string) {
    onChange(testCases.filter((tc) => tc.id !== id));
  }

  function dismissPending(uid: string) {
    setPending((p) => p.filter((x) => x.uid !== uid));
  }

  function useSuggestion(uid: string, suggestion: string) {
    // Reject double-clicks on the same suggestion button — a classify call
    // is already in flight for this uid or for this text.
    if (inflightUids.current.has(uid)) return;
    if (inflightTexts.current.has(suggestion)) return;
    setPending((p) =>
      p.map((x) =>
        x.uid === uid
          ? { uid: x.uid, state: "pending" as const, text: suggestion }
          : x,
      ),
    );
    void classify(suggestion, uid);
  }

  async function suggestFromJob() {
    if (!jobContext?.title && !jobContext?.description) {
      setErr("fill in the job title/description first");
      return;
    }
    setSuggesting(true);
    setErr(null);
    try {
      const res = await fetch("/api/jobs/suggest-criteria", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(jobContext),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "suggest failed");
      const arr: string[] = Array.isArray(data.criteria) ? data.criteria : [];
      if (arr.length === 0) {
        setErr("ai didn't return any suggestions");
        return;
      }
      submitText(arr.join("\n"));
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSuggesting(false);
    }
  }

  const enough = accepted >= minRequired;
  const pendingCount = pending.filter((p) => p.state === "pending").length;
  const hasUnresolved = pending.length > 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr,200px] gap-4">
      <div className="flex flex-col gap-3">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] tracking-[0.25em] uppercase text-green-400 mb-1">
              // test cases
            </div>
            <p className="text-[11px] text-neutral-500 leading-relaxed">
              write checks in plain english. ai turns each into a measurable test that runs against
              the submitted repo or url.
            </p>
          </div>
          <span
            className={`text-[10px] tracking-widest uppercase px-2 py-0.5 shrink-0 ${
              enough && !hasUnresolved
                ? "border border-green-500/50 text-green-400"
                : "border border-neutral-700 text-neutral-500"
            }`}
          >
            {accepted}/{max}
          </span>
        </div>

        {/* Input */}
        <div className="flex flex-col gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={!canAddMore}
            placeholder={
              canAddMore
                ? "e.g. README has setup steps\n(enter to classify, shift+enter for newline, paste a list to classify all at once)"
                : `max ${max} test cases reached`
            }
            rows={3}
            className="bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-3 py-2 text-xs focus:outline-none placeholder:text-neutral-700 resize-none disabled:opacity-50"
          />
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                if (input.trim()) {
                  submitText(input);
                  setInput("");
                }
              }}
              disabled={!input.trim() || !canAddMore}
              className="bg-green-500 hover:bg-green-400 disabled:opacity-30 text-black font-bold px-3 py-1.5 text-xs transition-colors"
            >
              add &rarr;
            </button>
            <button
              onClick={suggestFromJob}
              disabled={suggesting || !canAddMore}
              className="border border-neutral-700 hover:border-green-500 text-neutral-300 hover:text-green-400 px-3 py-1.5 text-xs transition-colors disabled:opacity-40"
            >
              {suggesting ? "thinking..." : "ai suggest from job &rarr;"}
            </button>
            {pendingCount > 0 && (
              <span className="text-[10px] text-neutral-600 ml-auto">
                {pendingCount} classifying...
              </span>
            )}
          </div>
        </div>

        {err && (
          <div className="text-xs px-3 py-2 border border-red-500/30 text-red-400 bg-red-500/10">
            {err}
          </div>
        )}

        {/* Cards */}
        <div className="flex flex-col gap-2">
          {testCases.map((tc) => (
            <CriterionCard
              key={tc.id}
              kind="accepted"
              testCase={tc}
              onRemove={() => removeAccepted(tc.id)}
            />
          ))}
          {pending.map((p) =>
            p.state === "pending" ? (
              <CriterionCard key={p.uid} kind="pending" text={p.text} />
            ) : (
              <CriterionCard
                key={p.uid}
                kind="rejected"
                text={p.text}
                reason={p.reason ?? "not measurable"}
                suggestions={p.suggestions ?? []}
                onUseSuggestion={(s) => useSuggestion(p.uid, s)}
                onDismiss={() => dismissPending(p.uid)}
              />
            ),
          )}
          {testCases.length === 0 && pending.length === 0 && (
            <div className="border border-dashed border-neutral-800 p-6 text-center text-[11px] text-neutral-600">
              no test cases yet. type one above, click a preset, or use{" "}
              <span className="text-neutral-400">ai suggest</span>.
            </div>
          )}
        </div>

        {!enough && testCases.length === 0 && pending.length > 0 && (
          <p className="text-[11px] text-neutral-600">
            need at least {minRequired} accepted test case{minRequired === 1 ? "" : "s"} before
            posting.
          </p>
        )}
      </div>

      <CommonChecksSidebar onPick={(t) => submitText(t)} disabled={!canAddMore} />
    </div>
  );
}

export function hasAuthoringErrors(testCases: TestCase[], minRequired = 1): string | null {
  if (testCases.length < minRequired)
    return `add at least ${minRequired} test case${minRequired === 1 ? "" : "s"}`;
  return null;
}
