"use client";

import { useState } from "react";
import { kindLabel, type TestCase, type TestResult, type TestResultStatus } from "@/lib/test-cases/types";

const STATUS_COLOR: Record<TestResultStatus, string> = {
  pass: "bg-green-400",
  fail: "bg-red-400",
  inconclusive: "bg-neutral-500",
};

const STATUS_LABEL: Record<TestResultStatus, string> = {
  pass: "pass",
  fail: "fail",
  inconclusive: "inconclusive",
};

export function TestResultRow({
  testCase,
  result,
}: {
  testCase: TestCase;
  result?: TestResult;
}) {
  const [open, setOpen] = useState(false);
  const status: TestResultStatus = result?.status ?? "inconclusive";

  return (
    <div className="border border-neutral-800 bg-neutral-900/30">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-neutral-900/60 transition-colors"
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_COLOR[status]}`} />
        <span className="text-xs text-neutral-200 flex-1 truncate">{testCase.text}</span>
        <span className="text-[10px] text-neutral-600 hidden sm:inline truncate max-w-[40%]">
          {result?.evidence ?? "no result"}
        </span>
        <span className="text-[10px] tracking-widest uppercase text-neutral-500 ml-2 shrink-0">
          {STATUS_LABEL[status]}
        </span>
        <span className="text-neutral-600 text-xs shrink-0">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 border-t border-neutral-800 flex flex-col gap-1.5">
          <Row label="kind" value={kindLabel(testCase.kind)} />
          <Row label="evidence" value={result?.evidence ?? "—"} />
          {result?.reasoning && <Row label="reasoning" value={result.reasoning} />}
          {typeof result?.durationMs === "number" && (
            <Row label="duration" value={`${result.durationMs} ms`} subtle />
          )}
          <ParamDetail tc={testCase} />
        </div>
      )}
    </div>
  );
}

function Row({ label, value, subtle }: { label: string; value: string; subtle?: boolean }) {
  return (
    <div className="flex gap-3 text-[11px]">
      <span className="text-neutral-600 tracking-widest uppercase w-20 shrink-0">{label}</span>
      <span className={subtle ? "text-neutral-600" : "text-neutral-300"}>{value}</span>
    </div>
  );
}

function ParamDetail({ tc }: { tc: TestCase }) {
  if (tc.kind === "repo_file") {
    const bits: string[] = [`path: ${tc.params.path}`];
    if (tc.params.mustContain) bits.push(`must contain: "${tc.params.mustContain}"`);
    if (tc.params.aiJudge) bits.push(`ai: ${tc.params.aiJudge}`);
    return <Row label="check" value={bits.join("  ·  ")} />;
  }
  if (tc.kind === "repo_content") {
    const re = tc.params.regex ? "regex " : "";
    return <Row label="check" value={`${tc.params.pathGlob}  ·  ${re}"${tc.params.pattern}"`} />;
  }
  const target = tc.params.url === "submission" ? "submitted url" : tc.params.url;
  const judge = tc.params.aiJudge ? `  ·  ai: ${tc.params.aiJudge}` : "";
  return <Row label="check" value={`${target}${judge}`} />;
}
