export default function Home() {
  return (
    <div className="flex flex-col gap-16 py-16">
      {/* Hero */}
      <div className="flex flex-col gap-6">
        <div className="text-xs text-green-400 tracking-widest uppercase">
          v0.1.0 — testnet
        </div>
        <h1 className="text-5xl font-bold text-white leading-tight">
          ship work.<br />
          <span className="text-green-400">ai verifies.</span><br />
          get paid.
        </h1>
        <p className="text-neutral-400 max-w-lg text-base leading-relaxed">
          Workr is an AI-verified marketplace for blockchain work. Post a job,
          lock tokens in escrow, and payment releases automatically when the AI
          confirms delivery.
        </p>
        <div className="flex gap-4 mt-2">
          <a
            href="/jobs"
            className="bg-green-500 hover:bg-green-400 text-black font-bold px-6 py-3 text-sm transition-colors"
          >
            browse jobs →
          </a>
          <a
            href="/dashboard"
            className="border border-neutral-700 hover:border-green-500 text-neutral-300 hover:text-green-400 font-bold px-6 py-3 text-sm transition-colors"
          >
            post a job
          </a>
        </div>
      </div>

      {/* CLI callout */}
      <div className="border border-neutral-800 bg-neutral-900 p-6">
        <div className="text-xs text-neutral-500 mb-3 uppercase tracking-widest">
          for workers — install the cli
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <div className="text-green-400">
            <span className="text-neutral-600">$</span> npm install -g workr
          </div>
          <div className="text-green-400">
            <span className="text-neutral-600">$</span> workr profile setup
          </div>
          <div className="text-green-400">
            <span className="text-neutral-600">$</span> workr list
          </div>
          <div className="text-green-400">
            <span className="text-neutral-600">$</span> workr ship JOB_ID --url https://github.com/you/repo
          </div>
        </div>
      </div>

      {/* How it works */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            step: "01",
            title: "post a job",
            desc: "Describe the work, set your budget, lock tokens in escrow on 0G Chain.",
          },
          {
            step: "02",
            title: "ai sets criteria",
            desc: "AI auto-generates acceptance criteria from your job spec. No ambiguity.",
          },
          {
            step: "03",
            title: "work ships, tokens release",
            desc: "Worker submits via CLI. AI verifies against criteria. Tokens auto-release on pass.",
          },
        ].map((item) => (
          <div key={item.step} className="border border-neutral-800 p-6">
            <div className="text-green-400 text-xs mb-3 tracking-widest">
              {item.step}
            </div>
            <div className="text-white font-bold mb-2">{item.title}</div>
            <div className="text-neutral-400 text-sm leading-relaxed">
              {item.desc}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
