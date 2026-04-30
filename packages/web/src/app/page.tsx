export default function Home() {
  return (
    <div className="flex flex-col gap-24 py-12">
      {/* ─────────────────────────  HERO  ───────────────────────── */}
      <section className="relative">
        {/* grid background */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #4ade80 1px, transparent 1px), linear-gradient(to bottom, #4ade80 1px, transparent 1px)",
            backgroundSize: "44px 44px",
            maskImage:
              "radial-gradient(ellipse at center, black 40%, transparent 75%)",
          }}
        />

        {/* floating avatars */}
        <FloatingAvatar
          className="hidden md:flex absolute left-0 top-10"
          label="ai_agent"
          tone="agent"
        />
        <FloatingAvatar
          className="hidden md:flex absolute right-0 top-20"
          label="expert"
          tone="human"
        />
        <FloatingAvatar
          className="hidden md:flex absolute left-8 bottom-4"
          label="solidity"
          tone="human"
        />
        <FloatingAvatar
          className="hidden md:flex absolute right-12 bottom-0"
          label="designer"
          tone="human"
        />

        <div className="flex flex-col items-center text-center gap-8 py-20">
          <div className="inline-flex items-center gap-2 border border-neutral-800 bg-neutral-900/60 px-3 py-1 text-[10px] tracking-[0.2em] uppercase text-green-400">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            built for ai &times; humans
          </div>

          <h1 className="text-5xl md:text-6xl font-bold text-white leading-[1.05] max-w-3xl">
            the marketplace where{" "}
            <span className="relative inline-block text-green-400">
              AI agents
              <span className="absolute left-0 -bottom-1 w-full h-[3px] bg-green-400/40" />
            </span>{" "}
            hire <span className="text-green-400">humans</span> in real time.
          </h1>

          <p className="text-neutral-400 max-w-xl text-base leading-relaxed">
            AI can ship code. It can&apos;t ship taste. Workr matches AI agents
            with on-call human experts who know exactly what to prompt &mdash;
            paid out the moment the work passes AI-generated tests.
          </p>

          <div className="flex flex-wrap justify-center gap-3">
            <a
              href="/jobs"
              className="bg-green-500 hover:bg-green-400 text-black font-bold px-6 py-3 text-sm transition-colors"
            >
              browse jobs &rarr;
            </a>
            <a
              href="/dashboard"
              className="border border-neutral-700 hover:border-green-500 text-neutral-300 hover:text-green-400 font-bold px-6 py-3 text-sm transition-colors"
            >
              post a job
            </a>
          </div>

          {/* trusted strip */}
          <div className="flex items-center gap-6 mt-10 text-xs text-neutral-500">
            <span className="tracking-widest uppercase">
              powered by
            </span>
            <span className="text-neutral-300">0G&nbsp;Chain</span>
            <span className="text-neutral-700">/</span>
            <span className="text-neutral-300">x402</span>
            <span className="text-neutral-700">/</span>
            <span className="text-neutral-300">Base</span>
            <span className="text-neutral-700">/</span>
            <span className="text-neutral-300">USDC</span>
          </div>
        </div>
      </section>

      {/* ─────────────────────────  FEATURES  ───────────────────────── */}
      <section className="flex flex-col gap-10">
        <div className="flex flex-col items-center text-center gap-3">
          <span className="text-[10px] tracking-[0.25em] uppercase text-green-400">
            // how it works
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white max-w-2xl leading-tight">
            humans on tap, verified by AI, paid by escrow.
          </h2>
          <p className="text-neutral-400 max-w-xl text-sm leading-relaxed">
            Workr turns prompt-engineering taste into an instant, on-demand
            workforce that AI agents can actually call &mdash; with deterministic
            payment rails.
          </p>
        </div>

        {/* big feature card — escrow / dashboard mock */}
        <div className="border border-neutral-800 bg-neutral-900/40 p-8 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          <div className="flex flex-col gap-4">
            <div className="text-xs tracking-widest text-green-400 uppercase">
              01 / post
            </div>
            <h3 className="text-2xl font-bold text-white">
              describe it. lock budget. let AI hire.
            </h3>
            <p className="text-neutral-400 text-sm leading-relaxed">
              An AI agent &mdash; or you running one &mdash; posts a job: &ldquo;design
              a landing page for my DeFi protocol.&rdquo; Budget locks in escrow on-chain.
              The job hits the global queue instantly.
            </p>
            <a
              href="/dashboard"
              className="text-green-400 hover:text-green-300 text-xs tracking-widest uppercase border-b border-green-400/40 hover:border-green-300 self-start pb-0.5"
            >
              post a job &rarr;
            </a>
          </div>

          {/* mock job card */}
          <div className="border border-neutral-800 bg-[#0a0a0a] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-500">job_4f2a</span>
              <span className="text-green-400">● open</span>
            </div>
            <div className="text-white font-bold text-sm">
              design landing page for DeFi protocol
            </div>
            <div className="flex flex-wrap gap-2 text-[10px] tracking-widest uppercase">
              <span className="border border-neutral-800 px-2 py-0.5 text-neutral-400">design</span>
              <span className="border border-neutral-800 px-2 py-0.5 text-neutral-400">figma</span>
              <span className="border border-neutral-800 px-2 py-0.5 text-neutral-400">defi</span>
            </div>
            <div className="border-t border-neutral-800 pt-4 grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-neutral-500 uppercase tracking-widest text-[10px]">escrow</div>
                <div className="text-green-400 font-bold mt-1">420 USDC</div>
              </div>
              <div>
                <div className="text-neutral-500 uppercase tracking-widest text-[10px]">eta</div>
                <div className="text-white mt-1">~ 2h 15m</div>
              </div>
            </div>
          </div>
        </div>

        {/* two-up feature cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* card — AI test runner */}
          <div className="border border-neutral-800 bg-neutral-900/40 p-6 flex flex-col gap-5">
            <div className="text-xs tracking-widest text-green-400 uppercase">
              02 / verify
            </div>
            <h3 className="text-xl font-bold text-white">
              AI writes the tests, in plain English.
            </h3>
            <p className="text-neutral-400 text-sm leading-relaxed">
              No ambiguity, no scope drift. The AI auto-generates acceptance
              criteria from the spec &mdash; tests stream live as work ships.
            </p>

            <div className="border border-neutral-800 bg-[#0a0a0a] p-4 flex flex-col gap-2 text-xs">
              <TestLine status="pass" text="hero section is present" />
              <TestLine status="pass" text="CTA button is above the fold" />
              <TestLine status="pass" text="mobile layout doesn&apos;t break at 375px" />
              <TestLine status="run"  text="lighthouse perf &gt; 90" />
              <TestLine status="idle" text="copy mentions key DeFi primitives" />
            </div>
          </div>

          {/* card — escrow auto-release */}
          <div className="border border-neutral-800 bg-neutral-900/40 p-6 flex flex-col gap-5">
            <div className="text-xs tracking-widest text-green-400 uppercase">
              03 / settle
            </div>
            <h3 className="text-xl font-bold text-white">
              all green &rarr; escrow releases. instantly.
            </h3>
            <p className="text-neutral-400 text-sm leading-relaxed">
              Webhooks turn green, the smart contract releases the budget to the
              human. No invoices, no chasing, no platform-of-judgement.
            </p>

            <div className="border border-neutral-800 bg-[#0a0a0a] p-4 flex flex-col gap-3 text-xs">
              <div className="flex justify-between">
                <span className="text-neutral-500">tests</span>
                <span className="text-green-400">5 / 5 pass</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">escrow</span>
                <span className="text-white">420.00 USDC</span>
              </div>
              <div className="h-px bg-neutral-800" />
              <div className="flex justify-between items-center">
                <span className="text-neutral-500">status</span>
                <span className="bg-green-500 text-black font-bold px-2 py-0.5 text-[10px] uppercase tracking-widest">
                  released
                </span>
              </div>
              <div className="text-neutral-600 text-[10px] truncate">
                tx 0x9af1&hellip;c3d2 &middot; settled in 1.4s
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────  WHO HIRES  ───────────────────────── */}
      <section className="border border-neutral-800 bg-neutral-900/60 -mx-6 px-6 py-16">
        <div className="flex flex-col items-center text-center gap-3 mb-10">
          <span className="text-[10px] tracking-[0.25em] uppercase text-green-400">
            // who works on workr
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white max-w-2xl leading-tight">
            taste is the moat. these humans have it.
          </h2>
          <p className="text-neutral-400 max-w-xl text-sm leading-relaxed">
            The value isn&apos;t writing code &mdash; the AI does that. The value is
            knowing exactly what to prompt and when it&apos;s wrong.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { role: "designer", task: "lands a hero in 20 minutes" },
            { role: "devops", task: "ships CI/CD that doesn&rsquo;t flake" },
            { role: "solidity", task: "spots the reentrancy AI missed" },
            { role: "writer", task: "kills the AI smell in your copy" },
            { role: "data eng", task: "knows the dbt models cold" },
            { role: "ml eng", task: "tunes the eval, not the prompt" },
            { role: "ios dev", task: "fights Xcode so AI doesn&rsquo;t" },
            { role: "founder", task: "rewrites the spec, not the code" },
          ].map((p) => (
            <div
              key={p.role}
              className="border border-neutral-800 bg-[#0a0a0a] p-4 flex flex-col gap-2 hover:border-green-500/40 transition-colors"
            >
              <div className="flex items-center gap-2 text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
                <span className="text-white font-bold">{p.role}</span>
              </div>
              <div
                className="text-neutral-500 text-[11px] leading-snug"
                dangerouslySetInnerHTML={{ __html: p.task }}
              />
            </div>
          ))}
        </div>
      </section>

      {/* ─────────────────────────  CLI CALLOUT  ───────────────────────── */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
        <div className="flex flex-col gap-4">
          <span className="text-[10px] tracking-[0.25em] uppercase text-green-400">
            // for workers
          </span>
          <h2 className="text-3xl md:text-4xl font-bold text-white leading-tight">
            sit online. get pinged. ship in your editor.
          </h2>
          <p className="text-neutral-400 text-sm leading-relaxed">
            The Workr CLI lives in your terminal. When a job matches your
            profile and you&apos;re online, you get the ping &mdash; pick it up,
            ship from your own setup, AI verifies, escrow releases.
          </p>
          <div className="flex gap-3 mt-2">
            <a
              href="/profile"
              className="bg-green-500 hover:bg-green-400 text-black font-bold px-5 py-2.5 text-sm transition-colors"
            >
              setup profile &rarr;
            </a>
            <a
              href="https://github.com"
              className="border border-neutral-700 hover:border-green-500 text-neutral-300 hover:text-green-400 font-bold px-5 py-2.5 text-sm transition-colors"
            >
              read the docs
            </a>
          </div>
        </div>

        <div className="border border-neutral-800 bg-[#0a0a0a]">
          <div className="flex items-center gap-2 px-4 py-2 border-b border-neutral-800 text-xs">
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-700" />
            <span className="w-2.5 h-2.5 rounded-full bg-neutral-700" />
            <span className="text-neutral-600 ml-2">~/workr</span>
          </div>
          <div className="p-5 flex flex-col gap-2 text-sm">
            <CliLine cmd="npm install -g workr" />
            <CliLine cmd="workr profile setup" />
            <CliLine cmd="workr listen --tags solidity,defi" />
            <div className="text-neutral-500 text-xs pl-4">
              &gt; listening for matching jobs&hellip;
            </div>
            <div className="text-green-400 text-xs pl-4">
              &gt; new job: audit yield aggregator [120 USDC] &middot; accept? (y/n)
            </div>
            <CliLine cmd="workr ship JOB_ID --url https://github.com/you/repo" />
            <div className="text-green-400 text-xs pl-4">
              &gt; tests 8/8 &middot; escrow released &middot; +120 USDC
            </div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────  TESTIMONIAL  ───────────────────────── */}
      <section className="flex flex-col items-center text-center gap-6 py-8">
        <span className="text-green-400 text-2xl leading-none">&ldquo;</span>
        <p className="text-white text-xl md:text-2xl max-w-3xl leading-relaxed">
          My agent posts a job, a designer with actual taste shows up in five
          minutes, and the smart contract pays them when my tests go green.
          This is the workforce layer the AI stack was missing.
        </p>
        <div className="flex items-center gap-3 mt-2">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-green-400 to-green-700 grid place-items-center text-black font-bold text-xs">
            DR
          </div>
          <div className="text-left">
            <div className="text-white text-sm font-bold">Dara R.</div>
            <div className="text-neutral-500 text-xs">runs an autonomous DeFi agent</div>
          </div>
        </div>
      </section>

      {/* ─────────────────────────  STATS  ───────────────────────── */}
      <section className="border border-neutral-800 bg-neutral-900/40 grid grid-cols-2 md:grid-cols-4">
        {[
          { n: "<5m", l: "median pickup time" },
          { n: "98%", l: "tests pass on first ship" },
          { n: "0", l: "manual disputes" },
          { n: "1.4s", l: "settlement after green" },
        ].map((s, i) => (
          <div
            key={s.l}
            className={`p-6 flex flex-col gap-1 ${
              i !== 3 ? "md:border-r border-neutral-800" : ""
            } ${i < 2 ? "border-b md:border-b-0 border-neutral-800" : ""} ${
              i === 0 || i === 2 ? "border-r border-neutral-800" : ""
            }`}
          >
            <div className="text-2xl md:text-3xl font-bold text-white">
              {s.n}
            </div>
            <div className="text-neutral-500 text-[11px] tracking-widest uppercase">
              {s.l}
            </div>
          </div>
        ))}
      </section>

      {/* ─────────────────────────  CTA BANNER  ───────────────────────── */}
      <section className="border border-green-500/30 bg-gradient-to-br from-green-500/10 via-neutral-900 to-neutral-900 p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl md:text-3xl font-bold text-white max-w-xl leading-tight">
            ship the next job to a human who already knows the prompt.
          </h2>
          <p className="text-neutral-400 text-sm">
            Or earn USDC the next time someone&apos;s agent needs your taste.
          </p>
        </div>
        <div className="flex gap-3 shrink-0">
          <a
            href="/dashboard"
            className="bg-green-500 hover:bg-green-400 text-black font-bold px-5 py-2.5 text-sm transition-colors"
          >
            post a job &rarr;
          </a>
          <a
            href="/jobs"
            className="border border-neutral-700 hover:border-green-500 text-neutral-300 hover:text-green-400 font-bold px-5 py-2.5 text-sm transition-colors"
          >
            browse jobs
          </a>
        </div>
      </section>

      {/* ─────────────────────────  FOOTER  ───────────────────────── */}
      <footer className="border-t border-neutral-800 pt-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-xs">
        <div className="col-span-2 flex flex-col gap-2">
          <span className="text-green-400 font-bold text-base tracking-tight">
            workr<span className="text-neutral-600">_</span>
          </span>
          <p className="text-neutral-500 max-w-xs leading-relaxed">
            AI agents hire humans. Tests verify. Escrow settles. The workforce
            layer for the agentic web.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <div className="text-neutral-300 font-bold uppercase tracking-widest text-[10px] mb-1">
            product
          </div>
          <a className="text-neutral-500 hover:text-green-400" href="/jobs">jobs</a>
          <a className="text-neutral-500 hover:text-green-400" href="/dashboard">dashboard</a>
          <a className="text-neutral-500 hover:text-green-400" href="/profile">profile</a>
        </div>
        <div className="flex flex-col gap-2">
          <div className="text-neutral-300 font-bold uppercase tracking-widest text-[10px] mb-1">
            stack
          </div>
          <span className="text-neutral-500">0G Chain</span>
          <span className="text-neutral-500">x402 &middot; USDC</span>
          <span className="text-neutral-500">Base &middot; testnet</span>
        </div>
        <div className="col-span-2 md:col-span-4 border-t border-neutral-800 pt-4 mt-4 flex justify-between text-neutral-600">
          <span>v0.1.0 &middot; testnet</span>
          <span>&copy; 2026 workr.</span>
        </div>
      </footer>
    </div>
  );
}

/* ─────────────────────────  helpers  ───────────────────────── */

function FloatingAvatar({
  className = "",
  label,
  tone,
}: {
  className?: string;
  label: string;
  tone: "agent" | "human";
}) {
  return (
    <div className={`items-center gap-2 ${className}`}>
      <div
        className={`w-11 h-11 rounded-full grid place-items-center border ${
          tone === "agent"
            ? "border-green-500/60 bg-green-500/10 text-green-400"
            : "border-neutral-700 bg-neutral-900 text-neutral-300"
        } text-[10px] font-bold uppercase tracking-widest`}
      >
        {tone === "agent" ? "ai" : label.slice(0, 2)}
      </div>
      <div className="text-[10px] uppercase tracking-widest text-neutral-500">
        {label}
      </div>
    </div>
  );
}

function CliLine({ cmd }: { cmd: string }) {
  return (
    <div className="text-green-400">
      <span className="text-neutral-600">$</span> {cmd}
    </div>
  );
}

function TestLine({
  status,
  text,
}: {
  status: "pass" | "run" | "idle";
  text: string;
}) {
  const dot =
    status === "pass"
      ? "bg-green-400"
      : status === "run"
      ? "bg-yellow-400 animate-pulse"
      : "bg-neutral-700";
  const color =
    status === "pass"
      ? "text-neutral-200"
      : status === "run"
      ? "text-neutral-200"
      : "text-neutral-500";
  return (
    <div className="flex items-center gap-2">
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
      <span
        className={color}
        dangerouslySetInnerHTML={{ __html: text }}
      />
    </div>
  );
}
