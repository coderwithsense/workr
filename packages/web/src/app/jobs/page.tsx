"use client";
import { useEffect, useState } from "react";
import { useWallet } from "@/lib/wallet";
import { signWalletAction } from "@/lib/auth-client";
import { TestResultList, TestResultSummary } from "@/components/test-cases/TestResultList";
import type { TestCase } from "@/lib/test-cases/types";

type Job = {
  id: string;
  title: string;
  description: string;
  skills: string[];
  reward: number;
  deadline: string;
  status: "open" | "in_progress" | "completed";
  clientName: string;
  acceptanceCriteria?: string[];
  testCases?: TestCase[];
};

export default function JobsPage() {
  const { address, signer } = useWallet();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [shipModal, setShipModal] = useState<Job | null>(null);
  const [shipUrl, setShipUrl] = useState("");
  const [shipMsg, setShipMsg] = useState("");
  const [shipping, setShipping] = useState(false);
  const [shipResult, setShipResult] = useState<any>(null);

  useEffect(() => {
    fetch("/api/jobs")
      .then((r) => r.json())
      .then((d) => setJobs(d.jobs || []))
      .finally(() => setLoading(false));
  }, []);

  const filtered = filter
    ? jobs.filter(
        (j) =>
          j.skills.some((s) => s.toLowerCase().includes(filter.toLowerCase())) ||
          j.title.toLowerCase().includes(filter.toLowerCase())
      )
    : jobs;

  async function handleShip(job: Job) {
    if (!address || !signer || !shipUrl.trim()) return;
    setShipping(true);
    try {
      // Sign with wallet to prove ownership
      const proof = await signWalletAction(signer, "ship-work");

      const res = await fetch("/api/ship", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: job.id,
          walletAddress: address,
          workerName: address,
          deliverableUrl: shipUrl.trim(),
          message: shipMsg.trim(),
          signature: proof.signature,
          signedAt: proof.signedAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setShipResult(data);
    } catch (e: any) {
      setShipResult({ error: e.message });
    } finally {
      setShipping(false);
    }
  }

  function closeModal() {
    setShipModal(null);
    setShipUrl("");
    setShipMsg("");
    setShipResult(null);
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="text-[10px] tracking-[0.25em] uppercase text-green-400 mb-1">
            // marketplace
          </div>
          <h1 className="text-2xl font-bold text-white">open jobs</h1>
          <p className="text-neutral-500 text-sm mt-1">
            {loading ? "loading..." : `${jobs.length} job${jobs.length !== 1 ? "s" : ""} available`}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="text"
            placeholder="filter by skill or title..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="bg-neutral-900 border border-neutral-700 text-neutral-200 px-4 py-2 text-sm focus:outline-none focus:border-green-500 w-56"
          />
          <a
            href="/dashboard/chat"
            className="text-xs text-green-400 border border-green-500/40 hover:border-green-500 hover:bg-green-500/10 px-3 py-2 transition-colors inline-flex items-center gap-2 whitespace-nowrap"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            post a job
          </a>
        </div>
      </div>

      {loading ? (
        <div className="text-neutral-600 text-sm py-12 text-center">
          <div className="flex items-center justify-center gap-2">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-bounce" />
            <span className="w-2 h-2 rounded-full bg-green-400 animate-bounce" style={{ animationDelay: "120ms" }} />
            <span className="w-2 h-2 rounded-full bg-green-400 animate-bounce" style={{ animationDelay: "240ms" }} />
          </div>
          <div className="mt-3">fetching jobs from database...</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 border border-neutral-800 bg-neutral-900/20">
          <div className="text-neutral-500 text-sm">no jobs found</div>
          <div className="text-neutral-700 text-xs mt-2">
            try clearing your filter or{" "}
            <a href="/dashboard/chat" className="text-green-400 hover:text-green-300 underline">
              post a new job
            </a>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filtered.map((job) => {
            const deadline = new Date(job.deadline);
            const daysLeft = Math.max(0, Math.ceil((deadline.getTime() - Date.now()) / 86400000));

            return (
              <div
                key={job.id}
                className="border border-neutral-800 hover:border-green-500/40 transition-colors p-6 flex gap-6 items-start group"
              >
                <div className="flex-1 flex flex-col gap-2">
                  <div className="flex items-center gap-3">
                    <span className="text-white font-bold">{job.title}</span>
                    <span className="text-xs bg-green-500/10 text-green-400 border border-green-500/20 px-2 py-0.5">
                      {job.status}
                    </span>
                    {((job.testCases?.length ?? job.acceptanceCriteria?.length ?? 0) > 0) && (
                      <span className="text-[10px] text-neutral-600 border border-neutral-800 px-1.5 py-0.5">
                        {job.testCases?.length ?? job.acceptanceCriteria!.length} test{(job.testCases?.length ?? job.acceptanceCriteria!.length) === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                  <p className="text-neutral-400 text-sm leading-relaxed">
                    {job.description}
                  </p>
                  <div className="flex gap-2 flex-wrap mt-1">
                    {job.skills.map((s) => (
                      <span
                        key={s}
                        className="text-xs text-neutral-500 border border-neutral-700 px-2 py-0.5"
                      >
                        #{s}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-4 text-xs text-neutral-600 mt-1">
                    <span>posted by {job.clientName}</span>
                    <span className="text-neutral-800">/</span>
                    <span className={daysLeft <= 2 ? "text-yellow-400" : ""}>
                      {daysLeft === 0 ? "due today" : `${daysLeft}d left`}
                    </span>
                  </div>
                </div>
                <div className="text-right flex flex-col gap-2 items-end min-w-[120px]">
                  <span className="text-green-400 font-bold text-lg">
                    {job.reward} 0G
                  </span>
                  <span className="text-xs text-neutral-600">#{job.id}</span>
                  {address && (
                    <button
                      onClick={() => setShipModal(job)}
                      className="mt-1 text-xs border border-green-500/40 text-green-400 hover:bg-green-500/10 hover:border-green-500 px-3 py-1.5 transition-colors opacity-0 group-hover:opacity-100"
                    >
                      ship work &rarr;
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="text-xs text-neutral-700 text-center">
        workers can also ship via CLI: <code className="text-neutral-500">workr ship &lt;job-id&gt; --url &lt;repo&gt;</code>
      </div>

      {/* Ship modal */}
      {shipModal && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={closeModal}>
          <div
            className="border border-neutral-800 bg-[#0a0a0a] w-full max-w-md flex flex-col gap-4 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            {shipResult ? (
              shipResult.error ? (
                <div className="flex flex-col gap-3">
                  <div className="text-red-400 font-bold text-sm">submission failed</div>
                  <div className="text-xs text-red-400/70">{shipResult.error}</div>
                  <button onClick={closeModal} className="text-xs text-neutral-500 hover:text-neutral-300 self-start">
                    close
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className={shipResult.status === "verified" ? "text-green-400 font-bold text-sm" : "text-yellow-400 font-bold text-sm"}>
                    {shipResult.status === "verified" ? "verified! all tests passed." : "submitted \u2014 needs review"}
                  </div>
                  <div className="text-xs text-neutral-400">
                    submission id: <span className="text-green-400 font-mono">{shipResult.submissionId}</span>
                  </div>
                  {shipResult.testCases?.length > 0 && (
                    <>
                      <TestResultSummary
                        testCases={shipResult.testCases}
                        testResults={shipResult.testResults || []}
                      />
                      <TestResultList
                        testCases={shipResult.testCases}
                        testResults={shipResult.testResults || []}
                      />
                    </>
                  )}
                  <div className="flex gap-2 mt-2">
                    <a
                      href={`/submissions/${shipResult.submissionId}`}
                      className="text-xs border border-green-500/40 text-green-400 hover:bg-green-500/10 hover:border-green-500 px-3 py-1.5 transition-colors"
                    >
                      view full report &rarr;
                    </a>
                    <button
                      onClick={closeModal}
                      className="text-xs border border-neutral-700 hover:border-green-500 text-neutral-400 hover:text-green-400 px-3 py-1.5 transition-colors"
                    >
                      close
                    </button>
                  </div>
                </div>
              )
            ) : (
              <>
                <div>
                  <div className="text-[10px] tracking-[0.25em] uppercase text-green-400 mb-1">
                    // ship work
                  </div>
                  <div className="text-white font-bold text-sm">{shipModal.title}</div>
                  <div className="text-xs text-neutral-500 mt-1">#{shipModal.id} / {shipModal.reward} 0G</div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] tracking-widest uppercase text-neutral-600">
                    public github repo url *
                  </label>
                  <input
                    type="url"
                    value={shipUrl}
                    onChange={(e) => setShipUrl(e.target.value)}
                    placeholder="https://github.com/you/repo"
                    className="bg-neutral-900 border border-neutral-700 focus:border-green-500 text-neutral-200 px-3 py-2 text-sm focus:outline-none"
                  />
                  <span className="text-[10px] text-neutral-600">
                    private repos coming soon · use a public repo for now
                  </span>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] tracking-widest uppercase text-neutral-600">
                    note (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={shipMsg}
                    onChange={(e) => setShipMsg(e.target.value)}
                    placeholder="What you built, how to test it..."
                    className="bg-neutral-900 border border-neutral-700 focus:border-green-500 text-neutral-200 px-3 py-2 text-sm focus:outline-none resize-none"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => handleShip(shipModal)}
                    disabled={!shipUrl.trim() || shipping}
                    className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-4 py-2 text-sm transition-colors"
                  >
                    {shipping ? "submitting..." : "submit + verify \u2192"}
                  </button>
                  <button
                    onClick={closeModal}
                    className="text-xs text-neutral-500 hover:text-neutral-300 px-3 py-2"
                  >
                    cancel
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
