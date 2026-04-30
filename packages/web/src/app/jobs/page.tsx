"use client";
import { useEffect, useState } from "react";

type Job = {
  id: string;
  title: string;
  description: string;
  skills: string[];
  reward: number;
  deadline: string;
  status: "open" | "in_progress" | "completed";
  clientName: string;
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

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

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">open jobs</h1>
          <p className="text-neutral-500 text-sm mt-1">
            {jobs.length} job{jobs.length !== 1 ? "s" : ""} available
          </p>
        </div>
        <input
          type="text"
          placeholder="filter by skill..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="bg-neutral-900 border border-neutral-700 text-neutral-200 px-4 py-2 text-sm focus:outline-none focus:border-green-500 w-56"
        />
      </div>

      {loading ? (
        <div className="text-neutral-600 text-sm py-12 text-center">
          fetching jobs...
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-neutral-600 text-sm py-12 text-center border border-neutral-800">
          no jobs found
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {filtered.map((job) => (
            <div
              key={job.id}
              className="border border-neutral-800 hover:border-green-500/40 transition-colors p-6 flex gap-6 items-start"
            >
              <div className="flex-1 flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <span className="text-white font-bold">{job.title}</span>
                  <span className="text-xs bg-green-500/10 text-green-400 border border-green-500/20 px-2 py-0.5">
                    {job.status}
                  </span>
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
                <div className="text-xs text-neutral-600 mt-1">
                  posted by {job.clientName} · deadline{" "}
                  {new Date(job.deadline).toLocaleDateString()}
                </div>
              </div>
              <div className="text-right flex flex-col gap-2 items-end min-w-[100px]">
                <span className="text-green-400 font-bold text-lg">
                  {job.reward} 0G
                </span>
                <span className="text-xs text-neutral-600">#{job.id}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
