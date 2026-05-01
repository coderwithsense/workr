"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet, shortAddr, OG_TESTNET } from "@/lib/wallet";
import {
  createBroker,
  createReadOnlyBroker,
  listChatProviders,
  getLedgerInfo,
  addLedger,
  depositLedger,
  fundProvider,
  getSavedProvider,
  saveProvider,
  clearSavedProvider,
  type ChatProvider,
  type LedgerInfo,
} from "@/lib/og/broker-client";

const TESTNET_RPC =
  process.env.NEXT_PUBLIC_OG_RPC_URL || "https://evmrpc-testnet.0g.ai";

const SKILLS = [
  "solidity", "frontend", "backend", "devops",
  "smart-contract-audit", "subgraph", "technical-writing",
  "ui-ux", "data-analysis", "ai-ml",
];

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-10 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-white">your profile</h1>
        <p className="text-neutral-500 text-sm mt-1">
          Connect a wallet, set up inference, save your worker handle.
        </p>
      </div>

      <InferenceSetup />
      <WorkerIdentity />
    </div>
  );
}

/* ─────────────────────────  inference setup  ───────────────────────── */

function InferenceSetup() {
  const {
    address,
    signer,
    connect,
    ready,
    chainId,
    onCorrectChain,
    switching,
    switchToOg,
  } = useWallet();

  const [broker, setBroker] = useState<any>(null);
  const [ledger, setLedger] = useState<LedgerInfo | null>(null);
  const [providers, setProviders] = useState<ChatProvider[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "broker" | "providers" | "deposit" | "fund">("");
  const [err, setErr] = useState<string | null>(null);

  // depositAmount in 0G — minimum 3 to create the ledger first time
  const [depositAmt, setDepositAmt] = useState("3");
  const [fundAmt, setFundAmt] = useState("1");

  // Init: build broker once we have a signer on the correct chain.
  useEffect(() => {
    if (!signer || !onCorrectChain) {
      setBroker(null);
      setLedger(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setBusy("broker");
      setErr(null);
      try {
        const b = await createBroker(signer);
        if (cancelled) return;
        setBroker(b);
        const l = await getLedgerInfo(b);
        if (!cancelled) setLedger(l);
      } catch (e: any) {
        if (!cancelled) setErr(e.message);
      } finally {
        if (!cancelled) setBusy("");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [signer, onCorrectChain]);

  // Load saved provider choice
  useEffect(() => {
    setChosen(getSavedProvider());
  }, []);

  const refreshLedger = useCallback(async () => {
    if (!broker) return;
    const l = await getLedgerInfo(broker);
    setLedger(l);
  }, [broker]);

  const loadProviders = useCallback(async () => {
    setBusy("providers");
    setErr(null);
    try {
      // Read-only broker — no wallet popup needed just to browse providers.
      const ro = await createReadOnlyBroker(TESTNET_RPC);
      const list = await listChatProviders(ro);
      setProviders(list);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  }, []);

  const onDeposit = useCallback(async () => {
    if (!broker) return;
    setBusy("deposit");
    setErr(null);
    try {
      // First time? Use addLedger. Already have one? Use depositFund.
      if (!ledger) {
        await addLedger(broker, depositAmt);
      } else {
        await depositLedger(broker, depositAmt);
      }
      await refreshLedger();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  }, [broker, depositAmt, ledger, refreshLedger]);

  const onFund = useCallback(async () => {
    if (!broker || !chosen) return;
    setBusy("fund");
    setErr(null);
    try {
      await fundProvider(broker, chosen, fundAmt);
      await refreshLedger();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  }, [broker, chosen, fundAmt, refreshLedger]);

  const onPick = useCallback((addr: string) => {
    saveProvider(addr);
    setChosen(addr);
  }, []);

  const onClearPick = useCallback(() => {
    clearSavedProvider();
    setChosen(null);
  }, []);

  /* ── render ── */

  return (
    <section className="border border-neutral-800 bg-neutral-900/40 p-6 flex flex-col gap-5">
      <div>
        <div className="text-[10px] tracking-[0.25em] uppercase text-green-400">
          // inference setup
        </div>
        <h2 className="text-lg font-bold text-white mt-1">
          fund your AI calls on 0G compute
        </h2>
        <p className="text-neutral-500 text-xs mt-1 leading-relaxed">
          One-time setup. Deposit into the ledger, pick a chatbot provider, lock
          some 0G into its sub-account. After that, the chat agent on the
          dashboard pays per call from your wallet.
        </p>
      </div>

      {!ready ? (
        <div className="text-xs text-neutral-500">loading…</div>
      ) : !address ? (
        <button
          onClick={connect}
          className="bg-green-500 hover:bg-green-400 text-black font-bold px-5 py-2.5 text-sm self-start"
        >
          connect wallet →
        </button>
      ) : (
        <>
          {/* wrong-network banner */}
          {!onCorrectChain && (
            <div className="flex items-center justify-between gap-3 border border-yellow-500/30 bg-yellow-500/5 px-4 py-3">
              <div className="text-xs text-yellow-300 leading-relaxed">
                <span className="font-bold">Wrong network.</span>{" "}
                MetaMask is on chain&nbsp;
                <span className="font-mono">{chainId ?? "?"}</span> — switch to{" "}
                <span className="font-bold">{OG_TESTNET.name}</span> (
                {OG_TESTNET.chainId}) to continue.
              </div>
              <button
                onClick={switchToOg}
                disabled={switching}
                className="shrink-0 bg-yellow-500 hover:bg-yellow-400 disabled:opacity-50 text-black font-bold px-4 py-1.5 text-xs"
              >
                {switching ? "switching…" : "switch network →"}
              </button>
            </div>
          )}

          {/* status grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <Stat label="wallet" value={shortAddr(address)} />
            <Stat
              label="network"
              value={onCorrectChain ? OG_TESTNET.name : `chain ${chainId ?? "?"}`}
              good={onCorrectChain}
            />
            <Stat
              label="ledger balance"
              value={ledger ? `${ledger.totalBalance} 0G` : "no ledger"}
              good={!!ledger}
            />
            <Stat
              label="provider"
              value={chosen ? shortAddr(chosen) : "not set"}
              good={!!chosen}
            />
          </div>

          {/* step 1: deposit */}
          <Step n="01" title="deposit into ledger">
            <p className="text-xs text-neutral-500">
              Min 3 0G to create the ledger on first deposit. Topping up later
              works with any amount.
            </p>
            <div className="flex gap-2 items-center">
              <input
                type="number"
                min="0"
                step="0.1"
                value={depositAmt}
                onChange={(e) => setDepositAmt(e.target.value)}
                className="bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-3 py-1.5 text-sm w-28 focus:outline-none"
              />
              <span className="text-neutral-500 text-xs">0G</span>
              <button
                onClick={onDeposit}
                disabled={busy !== "" || !broker || !onCorrectChain}
                className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-4 py-1.5 text-xs"
              >
                {busy === "deposit"
                  ? ledger ? "depositing…" : "creating ledger…"
                  : ledger ? "deposit →" : "create ledger →"}
              </button>
              <button
                onClick={refreshLedger}
                disabled={!broker}
                className="text-xs text-neutral-500 hover:text-green-400 px-2"
              >
                refresh
              </button>
            </div>
          </Step>

          {/* step 2: pick provider */}
          <Step n="02" title="pick a chatbot provider">
            <div className="flex items-center gap-3">
              <button
                onClick={loadProviders}
                disabled={busy !== "" || !onCorrectChain}
                className="text-xs border border-neutral-700 hover:border-green-500 hover:text-green-400 text-neutral-300 px-3 py-1.5 disabled:opacity-50"
              >
                {busy === "providers" ? "loading…" : providers.length ? "reload list" : "list providers"}
              </button>
              {chosen && (
                <button
                  onClick={onClearPick}
                  className="text-xs text-neutral-500 hover:text-red-400"
                >
                  clear choice
                </button>
              )}
            </div>

            {providers.length > 0 && (
              <div className="flex flex-col gap-2 mt-2">
                {providers.map((p) => (
                  <button
                    key={p.address}
                    onClick={() => onPick(p.address)}
                    className={`text-left border px-3 py-2 transition-colors ${
                      chosen === p.address
                        ? "border-green-500 bg-green-500/5"
                        : "border-neutral-800 hover:border-neutral-600"
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-white font-bold">
                        {p.model || "model"}
                      </span>
                      <span className="text-[10px] text-neutral-500 font-mono">
                        {shortAddr(p.address)}
                      </span>
                    </div>
                    <div className="text-[10px] text-neutral-500 truncate mt-0.5">
                      {p.endpoint}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Step>

          {/* step 3: fund provider */}
          <Step n="03" title="fund the provider sub-account">
            <p className="text-xs text-neutral-500">
              Locks a small amount into the chosen provider. Min 1 0G.
            </p>
            <div className="flex gap-2 items-center">
              <input
                type="number"
                min="0"
                step="0.1"
                value={fundAmt}
                onChange={(e) => setFundAmt(e.target.value)}
                className="bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-3 py-1.5 text-sm w-28 focus:outline-none"
              />
              <span className="text-neutral-500 text-xs">0G</span>
              <button
                onClick={onFund}
                disabled={busy !== "" || !broker || !chosen || !onCorrectChain}
                className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-4 py-1.5 text-xs"
              >
                {busy === "fund" ? "funding…" : "fund provider →"}
              </button>
            </div>
          </Step>

          {/* sub-account summary */}
          {ledger && ledger.subAccounts.length > 0 && (
            <div className="border border-neutral-800 bg-[#0a0a0a] p-3 text-xs">
              <div className="text-neutral-500 uppercase tracking-widest text-[10px] mb-2">
                provider sub-accounts
              </div>
              {ledger.subAccounts.map((sa) => (
                <div key={sa.provider} className="flex justify-between py-1">
                  <span className="text-neutral-400 font-mono">
                    {shortAddr(sa.provider)}
                  </span>
                  <span className="text-green-400">{sa.balance} 0G</span>
                </div>
              ))}
            </div>
          )}

          {err && (
            <div className="text-xs px-3 py-2 border border-red-500/30 text-red-400 bg-red-500/10">
              {err}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  good,
}: {
  label: string;
  value: string;
  good?: boolean;
}) {
  return (
    <div className="border border-neutral-800 bg-[#0a0a0a] p-3">
      <div className="text-[10px] tracking-widest uppercase text-neutral-600">
        {label}
      </div>
      <div
        className={`mt-1 text-sm font-mono ${
          good ? "text-green-400" : value === "not set" || value === "no ledger" ? "text-neutral-500" : "text-neutral-200"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 border-l border-neutral-800 pl-4">
      <div className="flex items-baseline gap-3">
        <span className="text-green-400 text-[10px] tracking-widest">{n}</span>
        <span className="text-white text-sm font-bold">{title}</span>
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

/* ─────────────────────────  worker identity (existing form)  ───────────────────────── */

function WorkerIdentity() {
  const { address } = useWallet();
  const [form, setForm] = useState({
    name: "",
    walletAddress: "",
    telegram: "",
    skills: [] as string[],
  });
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  // Auto-fill wallet from connected MetaMask
  useEffect(() => {
    if (address && !form.walletAddress) {
      setForm((f) => ({ ...f, walletAddress: address }));
    }
  }, [address, form.walletAddress]);

  function toggleSkill(skill: string) {
    setForm((f) => ({
      ...f,
      skills: f.skills.includes(skill)
        ? f.skills.filter((s) => s !== skill)
        : [...f.skills, skill],
    }));
  }

  async function handleSubmit() {
    if (!form.name || !form.walletAddress || form.skills.length === 0) {
      setMessage("Fill in all required fields.");
      setStatus("error");
      return;
    }
    setStatus("loading");
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setStatus("success");
      setMessage("Profile saved.");
    } catch (e: any) {
      setStatus("error");
      setMessage(e.message);
    }
  }

  return (
    <section className="border border-neutral-800 bg-neutral-900/40 p-6 flex flex-col gap-4">
      <div>
        <div className="text-[10px] tracking-[0.25em] uppercase text-green-400">
          // worker identity
        </div>
        <h2 className="text-lg font-bold text-white mt-1">your handle &amp; skills</h2>
        <p className="text-neutral-500 text-xs mt-1">
          This syncs with your CLI profile so jobs can match you.
        </p>
      </div>

      {[
        { label: "name / handle *", key: "name", placeholder: "vibe_coder_42" },
        { label: "wallet address *", key: "walletAddress", placeholder: "0x..." },
        { label: "telegram", key: "telegram", placeholder: "@yourhandle" },
      ].map((f) => (
        <div key={f.key} className="flex flex-col gap-1">
          <label className="text-[10px] text-neutral-500 uppercase tracking-widest">
            {f.label}
          </label>
          <input
            type="text"
            placeholder={f.placeholder}
            value={(form as any)[f.key]}
            onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
            className="bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-3 py-2 text-sm focus:outline-none"
          />
        </div>
      ))}

      <div className="flex flex-col gap-2">
        <label className="text-[10px] text-neutral-500 uppercase tracking-widest">
          skills *
        </label>
        <div className="flex flex-wrap gap-2">
          {SKILLS.map((s) => (
            <button
              key={s}
              onClick={() => toggleSkill(s)}
              className={`text-xs px-3 py-1 border transition-colors ${
                form.skills.includes(s)
                  ? "border-green-500 text-green-400 bg-green-500/10"
                  : "border-neutral-800 text-neutral-500 hover:border-neutral-600"
              }`}
            >
              #{s}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div
          className={`text-xs px-3 py-2 border ${
            status === "error"
              ? "border-red-500/30 text-red-400 bg-red-500/10"
              : "border-green-500/30 text-green-400 bg-green-500/10"
          }`}
        >
          {message}
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={status === "loading"}
        className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-5 py-2 text-sm self-start"
      >
        {status === "loading" ? "saving…" : "save profile →"}
      </button>
    </section>
  );
}
