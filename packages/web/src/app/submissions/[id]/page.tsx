"use client";

import { useEffect, useState } from "react";
import { TestResultList, TestResultSummary } from "@/components/test-cases/TestResultList";
import type { TestCase, TestResult } from "@/lib/test-cases/types";

type Submission = {
  submissionId: string;
  jobId: string;
  walletAddress: string;
  workerName?: string;
  deliverableUrl?: string | null;
  deliverableFile?: string | null;
  message?: string;
  status: "verified" | "needs_review" | string;
  submittedAt: string;
  testResults?: TestResult[];
};

type Job = {
  id: string;
  title: string;
  reward: number;
  testCases?: TestCase[];
  acceptanceCriteria?: string[];
};

export default function SubmissionPage({ params }: { params: { id: string } }) {
  const [sub, setSub] = useState<Submission | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(`/api/ship?submissionId=${encodeURIComponent(params.id)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "lookup failed");
        const found: Submission | undefined = data.submissions?.[0];
        if (!found) throw new Error("submission not found");
        if (cancelled) return;
        setSub(found);

        const jobsRes = await fetch("/api/jobs");
        const jobsData = await jobsRes.json();
        const matched = (jobsData.jobs ?? []).find((j: Job) => j.id === found.jobId) ?? null;
        if (!cancelled) setJob(matched);
      } catch (e: any) {
        if (!cancelled) setErr(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  if (loading) {
    return <div className="text-neutral-500 text-sm py-12 text-center">loading submission…</div>;
  }
  if (err || !sub) {
    return (
      <div className="border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-400">
        {err ?? "submission not found"}
      </div>
    );
  }

  const verified = sub.status === "verified";
  const testCases = job?.testCases ?? [];
  const results = sub.testResults ?? [];

  return (
    <div className="flex flex-col gap-6 max-w-3xl">
      <div>
        <div className="text-[10px] tracking-[0.25em] uppercase text-green-400 mb-1">
          // submission
        </div>
        <h1 className="text-2xl font-bold text-white">{job?.title ?? sub.jobId}</h1>
        <p className="text-neutral-500 text-sm mt-1">
          submitted {new Date(sub.submittedAt).toLocaleString()} · #{sub.submissionId}
        </p>
      </div>

      <div className="border border-neutral-800 bg-neutral-900/40 p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div
            className={`text-xs tracking-widest uppercase px-2 py-1 ${
              verified
                ? "bg-green-500 text-black"
                : "border border-yellow-500/40 text-yellow-400"
            }`}
          >
            {verified ? "verified" : "needs review"}
          </div>
          {testCases.length > 0 && (
            <TestResultSummary testCases={testCases} testResults={results} />
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-[11px]">
          <Field label="job" value={`#${sub.jobId}`} />
          <Field label="worker" value={sub.workerName ?? sub.walletAddress} />
          {sub.deliverableUrl && (
            <Field
              label="deliverable"
              value={sub.deliverableUrl}
              href={sub.deliverableUrl}
            />
          )}
          {sub.deliverableFile && <Field label="file" value={sub.deliverableFile} />}
          {sub.message && <Field label="note" value={sub.message} wide />}
        </div>
      </div>

      {testCases.length > 0 ? (
        <TestResultList testCases={testCases} testResults={results} />
      ) : (
        <div className="text-xs text-neutral-600 border border-dashed border-neutral-800 p-4">
          this submission's job has no test cases on record.
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  href,
  wide,
}: {
  label: string;
  value: string;
  href?: string;
  wide?: boolean;
}) {
  return (
    <div className={`flex gap-2 ${wide ? "sm:col-span-2" : ""}`}>
      <span className="text-neutral-600 tracking-widest uppercase w-20 shrink-0">{label}</span>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="text-green-400 hover:underline truncate">
          {value}
        </a>
      ) : (
        <span className="text-neutral-300 truncate">{value}</span>
      )}
    </div>
  );
}
