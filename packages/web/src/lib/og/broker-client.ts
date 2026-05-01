"use client";

/**
 * Browser-side 0G Compute broker. Runs against the connected wallet (MetaMask).
 *
 *   createBroker(signer)              — full broker (needs wallet)
 *   createReadOnlyBroker(rpcUrl)      — for listing providers without a popup
 *   listChatProviders(broker)         — chatbot services with endpoint+model
 *   getLedgerInfo(broker)             — ledger balance + per-provider sub-accounts
 *   addLedger(broker, amount0G)       — first-time ledger creation (min 3)
 *   depositLedger(broker, amount0G)   — top up an existing ledger
 *   fundProvider(broker, addr, amt)   — lock funds in a provider sub-account (min 1)
 *   chat(broker, addr, messages, opts) — signed chat completion
 */

let _sdk: any = null;
async function loadSdk() {
  if (_sdk) return _sdk;
  try {
    _sdk = await import("@0gfoundation/0g-compute-ts-sdk");
  } catch (e: any) {
    throw new Error(
      `0G Compute SDK not installed. Run: npm install @0gfoundation/0g-compute-ts-sdk ` +
        `(orig: ${e.message})`,
    );
  }
  return _sdk;
}

export type ChatProvider = {
  address: string;
  endpoint: string;
  model: string;
  serviceType?: string;
};

export type LedgerInfo = {
  /** Total balance across the ledger, in 0G (string with 4 dp). */
  totalBalance: string;
  /** Balance not locked in any provider sub-account, in 0G. */
  available: string;
  /** Per-provider sub-account balances. */
  subAccounts: { provider: string; balance: string }[];
};

const ONE_OG = 10n ** 18n;

function toUnits(amount0G: number | string): bigint {
  const n = typeof amount0G === "string" ? parseFloat(amount0G) : amount0G;
  if (!Number.isFinite(n) || n <= 0) throw new Error("amount must be > 0");
  // 6 dp of precision is plenty; round before scaling to bigint
  const scaled = BigInt(Math.round(n * 1e6));
  return (scaled * ONE_OG) / 1_000_000n;
}

function fromUnits(units: bigint): string {
  const whole = units / ONE_OG;
  const frac = units % ONE_OG;
  const fracStr = ((frac * 10_000n) / ONE_OG).toString().padStart(4, "0");
  return `${whole}.${fracStr}`;
}

/* ───────── broker creation ───────── */

export async function createBroker(signer: any) {
  const sdk = await loadSdk();
  return sdk.createZGComputeNetworkBroker(signer);
}

export async function createReadOnlyBroker(rpcUrl: string) {
  const sdk = await loadSdk();
  return sdk.createZGComputeNetworkReadOnlyBroker(rpcUrl);
}

/* ───────── providers ───────── */

/**
 * Pulls the chatbot services and resolves each one's endpoint + model.
 * Works with either a full broker (needs wallet) or a read-only broker.
 */
export async function listChatProviders(broker: any): Promise<ChatProvider[]> {
  const services: any[] = await broker.inference.listService();
  // ServiceStructOutput.serviceType is "chatbot" | "image" | "speech" | …
  const chats = services.filter((s) => s?.serviceType === "chatbot");

  // Read-only brokers don't expose getServiceMetadata; fall back to the raw
  // `url` and `model` fields on the service struct.
  const hasMetadata = typeof broker.inference?.getServiceMetadata === "function";

  const out = await Promise.all(
    chats.map(async (s) => {
      try {
        if (hasMetadata) {
          const meta = await broker.inference.getServiceMetadata(s.provider);
          return {
            address: s.provider,
            endpoint: meta.endpoint,
            model: meta.model,
            serviceType: s.serviceType,
          } as ChatProvider;
        }
        return {
          address: s.provider,
          endpoint: s.url,
          model: s.model,
          serviceType: s.serviceType,
        } as ChatProvider;
      } catch {
        return null;
      }
    }),
  );
  return out.filter(Boolean) as ChatProvider[];
}

/* ───────── ledger ───────── */

export async function getLedgerInfo(broker: any): Promise<LedgerInfo | null> {
  let ledger: any;
  try {
    ledger = await broker.ledger.getLedger();
  } catch {
    return null; // no ledger yet
  }
  if (!ledger) return null;

  const total = BigInt(ledger.totalBalance ?? 0);
  const available = BigInt(ledger.availableBalance ?? 0);

  // sub-account balances live on a separate call
  let subAccounts: { provider: string; balance: string }[] = [];
  try {
    const rows: any[] =
      (await broker.ledger.ledger?.getProvidersWithBalance?.("inference")) ?? [];
    subAccounts = rows.map((r) => ({
      provider: r[0],
      balance: fromUnits(BigInt(r[1] ?? 0)),
    }));
  } catch {
    /* fine — older SDK versions don't expose this */
  }

  return {
    totalBalance: fromUnits(total),
    available: fromUnits(available),
    subAccounts,
  };
}

/**
 * First-time ledger creation. Min 3 0G.
 * The SDK's depositFund will fail if the ledger doesn't exist yet, so the UI
 * should call this if `getLedgerInfo` returned null.
 */
export async function addLedger(broker: any, amount0G: number | string) {
  const n = typeof amount0G === "number" ? amount0G : parseFloat(String(amount0G));
  return broker.ledger.addLedger(n);
}

/**
 * Top up an existing ledger. Use addLedger() the first time.
 */
export async function depositLedger(broker: any, amount0G: number | string) {
  const n = typeof amount0G === "number" ? amount0G : parseFloat(String(amount0G));
  return broker.ledger.depositFund(n);
}

/**
 * Lock funds into a provider's inference sub-account. Min 1 0G.
 * Note: transferFund expects amount in NEURON (1e18 per 0G), per SDK docs.
 */
export async function fundProvider(
  broker: any,
  providerAddr: string,
  amount0G: number | string,
) {
  const units = toUnits(amount0G);
  return broker.ledger.transferFund(providerAddr, "inference", units);
}

/* ───────── chat ───────── */

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type ChatOpts = {
  jsonMode?: boolean;
  temperature?: number;
  max_tokens?: number;
};

export async function chat(
  broker: any,
  providerAddr: string,
  messages: ChatMessage[],
  opts: ChatOpts = {},
): Promise<{ content: string; raw: any }> {
  const { endpoint, model } = await broker.inference.getServiceMetadata(
    providerAddr,
  );
  const headers = await broker.inference.getRequestHeaders(providerAddr);

  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: opts.temperature ?? 0.3,
    max_tokens: opts.max_tokens ?? 800,
  };
  if (opts.jsonMode) body.response_format = { type: "json_object" };

  const res = await fetch(`${endpoint}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`inference ${res.status}: ${text.slice(0, 400)}`);
  }
  const data = await res.json();
  return { content: data?.choices?.[0]?.message?.content ?? "", raw: data };
}

/* ───────── localStorage for chosen provider ───────── */

const PROVIDER_KEY = "workr.inferenceProvider";

export function getSavedProvider(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(PROVIDER_KEY);
}
export function saveProvider(addr: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROVIDER_KEY, addr);
}
export function clearSavedProvider() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(PROVIDER_KEY);
}
