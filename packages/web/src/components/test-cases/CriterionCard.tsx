"use client";

import { kindLabel, type TestCase } from "@/lib/test-cases/types";

type Props =
  | {
      kind: "accepted";
      testCase: TestCase;
      onRemove: () => void;
    }
  | {
      kind: "rejected";
      text: string;
      reason: string;
      suggestions: string[];
      onUseSuggestion: (s: string) => void;
      onDismiss: () => void;
    }
  | {
      kind: "pending";
      text: string;
    };

export function CriterionCard(props: Props) {
  if (props.kind === "pending") {
    return (
      <div className="border border-neutral-800 bg-neutral-900/40 p-3 flex items-center gap-3">
        <span className="w-2 h-2 rounded-full bg-neutral-600 animate-pulse" />
        <span className="text-xs text-neutral-400 flex-1 truncate">{props.text}</span>
        <span className="text-[10px] text-neutral-600 tracking-widest uppercase">
          classifying
        </span>
      </div>
    );
  }

  if (props.kind === "accepted") {
    const { testCase, onRemove } = props;
    return (
      <div className="border border-green-500/40 bg-green-500/5 p-3 flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <span className="text-green-400 text-sm leading-none mt-0.5">&check;</span>
          <p className="text-xs text-neutral-100 flex-1 leading-relaxed">
            {testCase.text}
          </p>
          <button
            onClick={onRemove}
            className="text-neutral-500 hover:text-red-400 text-xs leading-none"
            aria-label="remove"
          >
            &times;
          </button>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] tracking-widest uppercase border border-green-500/30 text-green-400 px-2 py-0.5">
            {kindLabel(testCase.kind)}
          </span>
          <ParamSummary tc={testCase} />
        </div>
      </div>
    );
  }

  // rejected
  const { text, reason, suggestions, onUseSuggestion, onDismiss } = props;
  return (
    <div className="border border-amber-500/40 bg-amber-500/5 p-3 flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <span className="text-amber-400 text-sm leading-none mt-0.5">!</span>
        <p className="text-xs text-neutral-300 flex-1 leading-relaxed line-through decoration-amber-500/40">
          {text}
        </p>
        <button
          onClick={onDismiss}
          className="text-neutral-500 hover:text-red-400 text-xs leading-none"
          aria-label="dismiss"
        >
          &times;
        </button>
      </div>
      <p className="text-[11px] text-amber-300/80 leading-relaxed">{reason}</p>
      {suggestions.length > 0 && (
        <div className="flex flex-col gap-1.5 pt-1">
          <span className="text-[10px] tracking-widest uppercase text-neutral-600">
            try instead
          </span>
          <div className="flex flex-col gap-1">
            {suggestions.map((s, i) => (
              <button
                key={i}
                onClick={() => onUseSuggestion(s)}
                className="text-left text-[11px] px-2 py-1.5 border border-neutral-800 hover:border-green-500 text-neutral-300 hover:text-green-400 hover:bg-green-500/5 transition-all"
              >
                &rarr; {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ParamSummary({ tc }: { tc: TestCase }) {
  if (tc.kind === "repo_file") {
    const bits: string[] = [`file: ${tc.params.path}`];
    if (tc.params.mustContain) bits.push(`contains "${tc.params.mustContain}"`);
    if (tc.params.aiJudge) bits.push(`ai: ${tc.params.aiJudge}`);
    return <span className="text-[10px] text-neutral-500 truncate">{bits.join(" · ")}</span>;
  }
  if (tc.kind === "repo_content") {
    const re = tc.params.regex ? "regex " : "";
    return (
      <span className="text-[10px] text-neutral-500 truncate">
        {tc.params.pathGlob} · {re}"{tc.params.pattern}"
      </span>
    );
  }
  // url_live
  const target = tc.params.url === "submission" ? "submitted url" : tc.params.url;
  const judge = tc.params.aiJudge ? ` · ai: ${tc.params.aiJudge}` : "";
  return <span className="text-[10px] text-neutral-500 truncate">{target}{judge}</span>;
}
