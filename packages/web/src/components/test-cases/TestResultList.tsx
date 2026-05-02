"use client";

import { TestResultRow } from "./TestResultRow";
import type { TestCase, TestResult } from "@/lib/test-cases/types";

export function TestResultList({
  testCases,
  testResults,
}: {
  testCases: TestCase[];
  testResults: TestResult[];
}) {
  const byId = new Map(testResults.map((r) => [r.testCaseId, r]));
  return (
    <div className="flex flex-col gap-1.5">
      {testCases.map((tc) => (
        <TestResultRow key={tc.id} testCase={tc} result={byId.get(tc.id)} />
      ))}
    </div>
  );
}

export function TestResultSummary({
  testCases,
  testResults,
}: {
  testCases: TestCase[];
  testResults: TestResult[];
}) {
  const total = testCases.length;
  const passed = testResults.filter((r) => r.status === "pass").length;
  const failed = testResults.filter((r) => r.status === "fail").length;
  const inconclusive = testResults.filter((r) => r.status === "inconclusive").length;
  const allPass = total > 0 && passed === total;

  return (
    <div className="flex items-center gap-3">
      <div
        className={`text-xs tracking-widest uppercase px-2 py-1 ${
          allPass
            ? "bg-green-500 text-black"
            : failed > 0
              ? "border border-red-500/50 text-red-400"
              : "border border-neutral-700 text-neutral-400"
        }`}
      >
        {passed}/{total} passed
      </div>
      <div className="text-[11px] text-neutral-500">
        {failed > 0 && <span className="text-red-400">{failed} failed</span>}
        {failed > 0 && inconclusive > 0 && <span> · </span>}
        {inconclusive > 0 && <span>{inconclusive} inconclusive</span>}
      </div>
    </div>
  );
}
