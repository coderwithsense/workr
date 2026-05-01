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
import {
  kvSetClient,
  PROFILE_STREAM_ID,
} from "@/lib/og/storage-kv-client";
import { OG_PUBLIC } from "@/lib/og/config";

const TESTNET_RPC = OG_PUBLIC.rpcUrl;

const SKILLS = [
  "solidity", "frontend", "backend", "devops",
  "smart-contract-audit", "subgraph", "technical-writing",
  "ui-ux", "data-analysis", "ai-ml",
];

/* ─────────────────────────  page  ───────────────────────── */

export default function ProfilePage() {
  return (
    <div className="flex flex-col gap-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-white">your profile</h1>
        <p className="text-neutral-500 text-sm mt-1">
          Identity, on-chain status, and inference setup — all in one place.
        </p>
      </div>

      <StatusBand />
      <WorkerIdentity />
      <InferenceSetup />
    </div>
  );
}

/* ─────────────────────────  status band (always at top)  ───────────────────────── */

function StatusBand() {
  const { address, ready, chainId, onCorrectChain } = useWallet();

  // Read ledger + provider summary from the same source the setup section uses.
  // We deliberately don't create a broker here — just show what we know.
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => setChosen(getSavedProvider()), []);

  return (
    <section className="grid grid-cols-2 md:grid-cols-4 gap-2">
      <Stat
        label="wallet"
        value={ready ? (address ? shortAddr(address) : "not connected") : "loading"}
        tone={address ? "good" : "muted"}
      />
      <Stat
        label="network"
        value={
          !address
            ? "—"
            : onCorrectChain
            ? OG_TESTNET.name.replace("0G-", "")
            : `chain ${chainId ?? "?"}`
        }
        tone={!address ? "muted" : onCorrectChain ? "good" : "warn"}
      />
      <Stat
        label="ledger"
        value={address && onCorrectChain ? "see below" : "—"}
        tone="muted"
      />
      <Stat
        label="provider"
        value={chosen ? shortAddr(chosen) : "not picked"}
        tone={chosen ? "good" : "muted"}
      />
    </section>
  );
}

/* ─────────────────────────  worker identity (KV-backed)  ───────────────────────── */

type ProfileForm = {
  name: string;
  telegram: string;
  skills: string[];
};

/** localStorage key for a wallet's cached profile. */
const lsKey = (addr: string) => `workr:profile:${addr.toLowerCase()}`;

function stashProfile(addr: string, profile: Record<string, unknown>) {
  try {
    localStorage.setItem(lsKey(addr), JSON.stringify(profile));
  } catch { /* quota / SSR — ignore */ }
}

function unstashProfile(addr: string): Record<string, any> | null {
  try {
    const raw = localStorage.getItem(lsKey(addr));
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function WorkerIdentity() {
  const { address, signer, connect, ready, onCorrectChain, switchToOg, switching } = useWallet();

  const [form, setForm] = useState<ProfileForm>({
    name: "",
    telegram: "",
    skills: [],
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState(false);

  // Pre-fill from localStorage instantly, then try API (server cache → KV node).
  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    setLoading(true);
    setErr(null);

    // Instant hydrate from localStorage (survives dev-server restarts).
    const stashed = unstashProfile(address);
    if (stashed) {
      setForm({
        name: stashed.name ?? "",
        telegram: stashed.telegram ?? "",
        skills: stashed.skills ?? [],
      });
      setSavedAt(stashed.updatedAt ?? null);
      setHasProfile(true);
      setLastTx(stashed.lastTxHash ?? null);
      setLoading(false);
      // Don't return — still try the API to pick up any server-side updates.
    }

    fetch(`/api/profile?wallet=${address}`)
      .then(async (r) => {
        if (cancelled) return;
        if (r.status === 404) {
          if (!stashed) setHasProfile(false);
          return;
        }
        const data = await r.json();
        if (!r.ok) throw new Error(data.error || "load failed");
        setForm({
          name: data.profile?.name ?? "",
          telegram: data.profile?.telegram ?? "",
          skills: data.profile?.skills ?? [],
        });
        setSavedAt(data.profile?.updatedAt ?? null);
        setHasProfile(true);
      })
      .catch((e) => !cancelled && setErr(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [address]);

  function toggleSkill(s: string) {
    setForm((f) => ({
      ...f,
      skills: f.skills.includes(s)
        ? f.skills.filter((x) => x !== s)
        : [...f.skills, s],
    }));
  }

  async function save() {
    if (!address || !signer) return;
    if (!onCorrectChain) {
      setErr("switch to 0G testnet first");
      return;
    }
    if (!form.name || form.skills.length === 0) {
      setErr("name and at least one skill are required");
      return;
    }

    setSaving(true);
    setErr(null);
    setLastTx(null);
    try {
      const profileJson = {
        walletAddress: address,
        name: form.name,
        telegram: form.telegram || null,
        skills: form.skills,
        updatedAt: new Date().toISOString(),
        // these stay null/0 in v0 — verifier will update them later
        iNFTTokenId: null,
        completedJobs: 0,
      };
      const { txHash } = await kvSetClient(
        signer,
        PROFILE_STREAM_ID,
        address.toLowerCase(),
        profileJson,
      );
      setSavedAt(profileJson.updatedAt);
      setHasProfile(true);
      setLastTx(txHash);

      // Mirror into server cache so GET /api/profile?wallet=… works on reload.
      fetch("/api/profile/cache", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile: { ...profileJson, lastTxHash: txHash }, txHash }),
      }).catch(() => {}); // fire-and-forget

      // Also stash in localStorage so it survives dev-server restarts.
      stashProfile(address, { ...profileJson, lastTxHash: txHash });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="border border-neutral-800 bg-neutral-900/40 p-5 flex flex-col gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">identity</h2>
          <p className="text-neutral-500 text-xs mt-0.5">
            Saved on 0G Storage KV. Used by the CLI to match you to jobs.
          </p>
        </div>
        {savedAt && (
          <span className="text-[10px] text-neutral-600">
            saved {new Date(savedAt).toLocaleString()}
          </span>
        )}
      </div>

      {!ready ? (
        <div className="text-xs text-neutral-500">loading…</div>
      ) : !address ? (
        <button
          onClick={connect}
          className="self-start bg-green-500 hover:bg-green-400 text-black font-bold px-4 py-2 text-sm"
        >
          connect wallet to edit →
        </button>
      ) : loading ? (
        <div className="text-xs text-neutral-500">loading profile…</div>
      ) : (
        <>
          <div className="flex flex-col gap-3">
            <Field
              label="wallet"
              hint="from the connected wallet"
              readOnly
              value={shortAddr(address)}
            />
            <Field
              label="handle"
              required
              placeholder="vibe_coder_42"
              value={form.name}
              onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            />
            <Field
              label="telegram"
              placeholder="@yourhandle"
              value={form.telegram}
              onChange={(v) => setForm((f) => ({ ...f, telegram: v }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs text-neutral-500 uppercase tracking-widest">
              skills *
            </label>
            <div className="flex flex-wrap gap-1.5">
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

          {!onCorrectChain ? (
            <div className="flex items-center justify-between gap-3 border border-yellow-500/30 bg-yellow-500/5 px-4 py-3">
              <div className="text-xs text-yellow-300 leading-relaxed">
                Switch to <span className="font-bold">{OG_TESTNET.name}</span>{" "}
                to save your profile on-chain.
              </div>
              <button
                onClick={switchToOg}
                disabled={switching}
                className="shrink-0 bg-yellow-500 hover:bg-yellow-400 disabled:opacity-50 text-black font-bold px-4 py-1.5 text-xs"
              >
                {switching ? "switching…" : "switch network →"}
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <button
                  onClick={save}
                  disabled={saving}
                  className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-4 py-2 text-sm"
                >
                  {saving
                    ? "saving on-chain…"
                    : hasProfile
                    ? "save changes →"
                    : "create profile →"}
                </button>
                {saving && (
                  <span className="text-xs text-neutral-500">
                    check MetaMask
                  </span>
                )}
                {!saving && lastTx && (
                  <span className="text-xs text-green-400 truncate">
                    ✓ saved · tx {lastTx.slice(0, 10)}…
                  </span>
                )}
              </div>
              <p className="text-[10px] text-neutral-600 leading-relaxed">
                Saving sends a small KV write tx from your wallet on 0G testnet.
              </p>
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

/* ─────────────────────────  inference setup (collapsing steps)  ───────────────────────── */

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
  const [providersLoading, setProvidersLoading] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "broker" | "deposit" | "fund">("");
  const [err, setErr] = useState<string | null>(null);

  const [depositAmt, setDepositAmt] = useState("3");
  const [fundAmt, setFundAmt] = useState("1");
  const [open, setOpen] = useState(true); // section collapse

  // Hydrate saved provider choice.
  useEffect(() => setChosen(getSavedProvider()), []);

  // Build broker once we have a signer on the right chain.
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

  // Lazy-load provider list once on mount (read-only, no popup).
  useEffect(() => {
    let cancelled = false;
    setProvidersLoading(true);
    (async () => {
      try {
        const ro = await createReadOnlyBroker(TESTNET_RPC);
        const list = await listChatProviders(ro);
        if (!cancelled) setProviders(list);
      } catch {
        /* silent — banner shows on real failures */
      } finally {
        if (!cancelled) setProvidersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshLedger = useCallback(async () => {
    if (!broker) return;
    const l = await getLedgerInfo(broker);
    setLedger(l);
  }, [broker]);

  const onDeposit = useCallback(async () => {
    if (!broker) return;
    setBusy("deposit");
    setErr(null);
    try {
      if (!ledger) await addLedger(broker, depositAmt);
      else await depositLedger(broker, depositAmt);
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

  // Per-step done state — drives the collapse.
  const stepDone = {
    network: !!address && onCorrectChain,
    ledger: !!ledger,
    provider: !!chosen,
    funded:
      !!ledger &&
      !!chosen &&
      ledger.subAccounts.some(
        (s) => s.provider.toLowerCase() === chosen.toLowerCase() && parseFloat(s.balance) > 0,
      ),
  };
  const allDone =
    stepDone.network && stepDone.ledger && stepDone.provider && stepDone.funded;

  return (
    <section className="border border-neutral-800 bg-neutral-900/40">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between p-5 hover:bg-neutral-900/40 transition-colors"
      >
        <div className="flex items-center gap-3 text-left">
          <span
            className={`w-2 h-2 rounded-full ${
              allDone ? "bg-green-400" : "bg-yellow-400"
            }`}
          />
          <div>
            <h2 className="text-base font-bold text-white">
              {allDone ? "inference is funded" : "set up inference"}
            </h2>
            <p className="text-neutral-500 text-xs mt-0.5">
              {allDone
                ? "your wallet pays per AI call from a 0G compute provider"
                : "one-time: deposit 0G, pick a provider, fund its sub-account"}
            </p>
          </div>
        </div>
        <span className="text-neutral-500 text-xs">{open ? "hide" : "show"}</span>
      </button>

      {open && (
        <div className="px-5 pb-5 flex flex-col gap-4">
          {!ready ? (
            <div className="text-xs text-neutral-500">loading…</div>
          ) : !address ? (
            <button
              onClick={connect}
              className="bg-green-500 hover:bg-green-400 text-black font-bold px-4 py-2 text-sm self-start"
            >
              connect wallet →
            </button>
          ) : !onCorrectChain ? (
            <div className="flex items-center justify-between gap-3 border border-yellow-500/30 bg-yellow-500/5 px-4 py-3">
              <div className="text-xs text-yellow-300 leading-relaxed">
                <span className="font-bold">Wrong network.</span> MetaMask is on
                chain&nbsp;<span className="font-mono">{chainId ?? "?"}</span> —
                switch to <span className="font-bold">{OG_TESTNET.name}</span>{" "}
                ({OG_TESTNET.chainId}).
              </div>
              <button
                onClick={switchToOg}
                disabled={switching}
                className="shrink-0 bg-yellow-500 hover:bg-yellow-400 disabled:opacity-50 text-black font-bold px-4 py-1.5 text-xs"
              >
                {switching ? "switching…" : "switch network →"}
              </button>
            </div>
          ) : (
            <>
              {/* Step 1 — ledger */}
              <CollapsibleStep
                done={stepDone.ledger}
                label="ledger"
                summary={
                  ledger
                    ? `${ledger.totalBalance} 0G total · ${ledger.available} available`
                    : "no ledger yet"
                }
                actionLabel={ledger ? "top up" : "create"}
              >
                <p className="text-xs text-neutral-500">
                  {ledger
                    ? "Top up the unified balance. Used across all providers you fund."
                    : "First-time creation locks 3 0G. You can top up later in any amount."}
                </p>
                <div className="flex gap-2 items-center">
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={depositAmt}
                    onChange={(e) => setDepositAmt(e.target.value)}
                    className="bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-3 py-1.5 text-sm w-24 focus:outline-none"
                  />
                  <span className="text-neutral-500 text-xs">0G</span>
                  <button
                    onClick={onDeposit}
                    disabled={busy !== "" || !broker}
                    className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-4 py-1.5 text-xs"
                  >
                    {busy === "deposit"
                      ? ledger
                        ? "depositing…"
                        : "creating ledger…"
                      : ledger
                      ? `deposit ${depositAmt} 0G →`
                      : `create ledger · ${depositAmt} 0G →`}
                  </button>
                  <button
                    onClick={refreshLedger}
                    disabled={!broker}
                    className="text-xs text-neutral-500 hover:text-green-400 px-2"
                  >
                    refresh
                  </button>
                </div>
              </CollapsibleStep>

              {/* Step 2 — provider */}
              <CollapsibleStep
                done={stepDone.provider}
                label="provider"
                summary={
                  chosen
                    ? shortAddr(chosen)
                    : providersLoading
                    ? "loading providers…"
                    : `${providers.length} chatbot providers available`
                }
                actionLabel={chosen ? "change" : "pick one"}
              >
                {chosen && (
                  <div className="flex items-center gap-3 mb-2 text-xs">
                    <span className="text-neutral-500">picked:</span>
                    <span className="text-green-400 font-mono">
                      {shortAddr(chosen)}
                    </span>
                    <button
                      onClick={() => {
                        clearSavedProvider();
                        setChosen(null);
                      }}
                      className="text-neutral-500 hover:text-red-400"
                    >
                      clear
                    </button>
                  </div>
                )}
                {providers.length === 0 && !providersLoading ? (
                  <p className="text-xs text-neutral-500">
                    no chatbot providers responded — try refreshing in a minute.
                  </p>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    {providers.map((p) => (
                      <button
                        key={p.address}
                        onClick={() => {
                          saveProvider(p.address);
                          setChosen(p.address);
                        }}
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
              </CollapsibleStep>

              {/* Step 3 — fund the chosen provider */}
              <CollapsibleStep
                done={stepDone.funded}
                label="provider sub-account"
                summary={
                  !chosen
                    ? "pick a provider first"
                    : (() => {
                        const sa = ledger?.subAccounts.find(
                          (s) =>
                            s.provider.toLowerCase() === chosen.toLowerCase(),
                        );
                        return sa ? `${sa.balance} 0G locked` : "not funded";
                      })()
                }
                actionLabel="fund"
                disabled={!chosen}
              >
                <p className="text-xs text-neutral-500">
                  Locks 0G into the chosen provider so they accept your requests.
                  Min 1 0G. Refundable.
                </p>
                <div className="flex gap-2 items-center">
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={fundAmt}
                    onChange={(e) => setFundAmt(e.target.value)}
                    className="bg-[#0a0a0a] border border-neutral-800 focus:border-green-500 text-neutral-200 px-3 py-1.5 text-sm w-24 focus:outline-none"
                  />
                  <span className="text-neutral-500 text-xs">0G</span>
                  <button
                    onClick={onFund}
                    disabled={busy !== "" || !broker || !chosen}
                    className="bg-green-500 hover:bg-green-400 disabled:opacity-50 text-black font-bold px-4 py-1.5 text-xs"
                  >
                    {busy === "fund" ? "funding…" : `fund ${fundAmt} 0G →`}
                  </button>
                </div>
              </CollapsibleStep>

              {/* All sub-account balances at a glance */}
              {ledger && ledger.subAccounts.length > 0 && (
                <div className="border border-neutral-800 bg-[#0a0a0a] p-3 text-xs">
                  <div className="text-neutral-500 uppercase tracking-widest text-[10px] mb-2">
                    your provider sub-accounts
                  </div>
                  {ledger.subAccounts.map((sa) => (
                    <div key={sa.provider} className="flex justify-between py-1">
                      <span className="text-neutral-400 font-mono">
                        {shortAddr(sa.provider)}
                        {chosen?.toLowerCase() === sa.provider.toLowerCase() && (
                          <span className="ml-2 text-green-400">★</span>
                        )}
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
        </div>
      )}
    </section>
  );
}

/* ─────────────────────────  shared bits  ───────────────────────── */

function Stat({
  label,
  value,
  tone = "muted",
}: {
  label: string;
  value: string;
  tone?: "good" | "warn" | "muted";
}) {
  const valueClass =
    tone === "good"
      ? "text-green-400"
      : tone === "warn"
      ? "text-yellow-400"
      : "text-neutral-300";
  return (
    <div className="border border-neutral-800 bg-[#0a0a0a] p-2.5">
      <div className="text-[10px] tracking-widest uppercase text-neutral-600">
        {label}
      </div>
      <div className={`mt-1 text-xs font-mono truncate ${valueClass}`}>
        {value}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  hint,
  required,
  readOnly,
}: {
  label: string;
  value: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  readOnly?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <label className="text-xs text-neutral-500 uppercase tracking-widest">
          {label} {required && <span className="text-green-400">*</span>}
        </label>
        {hint && <span className="text-[10px] text-neutral-600">{hint}</span>}
      </div>
      <input
        type="text"
        readOnly={readOnly}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        className={`bg-[#0a0a0a] border border-neutral-800 ${
          readOnly
            ? "text-neutral-500 cursor-not-allowed"
            : "focus:border-green-500 text-neutral-200"
        } px-3 py-2 text-sm focus:outline-none font-mono`}
      />
    </div>
  );
}

/**
 * One step in the inference setup flow. Renders as a one-line summary when
 * collapsed; expands to show the action when the user clicks it.
 */
function CollapsibleStep({
  done,
  label,
  summary,
  actionLabel,
  disabled,
  children,
}: {
  done: boolean;
  label: string;
  summary: string;
  actionLabel: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  // Auto-expand if not done; stay collapsed once done (user can re-open).
  const [open, setOpen] = useState(!done);
  // If the done state changes, react to it.
  useEffect(() => {
    setOpen(!done);
  }, [done]);

  return (
    <div className="border border-neutral-800">
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={disabled}
        className={`w-full flex items-center justify-between px-3 py-2.5 text-xs transition-colors ${
          disabled ? "opacity-60" : "hover:bg-neutral-900/60"
        }`}
      >
        <div className="flex items-center gap-3 text-left">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              done ? "bg-green-400" : "bg-neutral-700"
            }`}
          />
          <span className="text-white font-bold uppercase tracking-widest text-[10px]">
            {label}
          </span>
          <span className="text-neutral-400">{summary}</span>
        </div>
        <span className="text-neutral-500">
          {open ? "hide" : done ? "edit" : actionLabel + " →"}
        </span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-1 flex flex-col gap-2 border-t border-neutral-800">
          {children}
        </div>
      )}
    </div>
  );
}
