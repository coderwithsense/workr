/**
 * Central 0G config.
 *
 * `getOgConfig()` is server-only — it reads env vars including the server
 * signer key. Never import it from a client component.
 *
 * For browser code, use the `OG_PUBLIC` constants below — they hold every
 * non-secret default (RPC, indexer, KV node) so we have ONE place to update
 * endpoints when 0G ships new ones.
 */

export type OgNetwork = "testnet" | "mainnet";

/* ─────────────────────────  public defaults (browser-safe)  ───────────────────────── */

const TESTNET_PUBLIC = {
  rpcUrl: "https://evmrpc-testnet.0g.ai",
  storageIndexerUrl: "https://indexer-storage-testnet-turbo.0g.ai",
  kvNodeUrl: "http://178.238.236.119:6789",
};

const MAINNET_PUBLIC = {
  rpcUrl: "https://evmrpc.0g.ai",
  storageIndexerUrl: "https://indexer-storage.0g.ai",
  kvNodeUrl: "http://178.238.236.119:6789", // TODO: replace once mainnet KV is live
};

/**
 * Browser-safe constants. Override in the browser via NEXT_PUBLIC_* env vars
 * when needed. These are the SAME defaults the server uses, so the browser
 * and server agree on which network they're hitting.
 */
export const OG_PUBLIC = (() => {
  const network = (process.env.NEXT_PUBLIC_OG_NETWORK ||
    process.env.OG_NETWORK ||
    "testnet") as OgNetwork;
  const d = network === "mainnet" ? MAINNET_PUBLIC : TESTNET_PUBLIC;
  return {
    network,
    rpcUrl: process.env.NEXT_PUBLIC_OG_RPC_URL || d.rpcUrl,
    storageIndexerUrl:
      process.env.NEXT_PUBLIC_OG_STORAGE_INDEXER || d.storageIndexerUrl,
    kvNodeUrl: process.env.NEXT_PUBLIC_OG_KV_NODE_URL || d.kvNodeUrl,
  };
})();

/* ─────────────────────────  server-only config  ───────────────────────── */

export type OgConfig = {
  network: OgNetwork;
  rpcUrl: string;
  storageIndexerUrl: string;
  kvNodeUrl: string;
  /** Server signer for system-level storage writes (job specs, audit trail). */
  privateKey: string;
  walletAddress?: string;
  /** Default chat model id. */
  model: string;
};

let cached: OgConfig | null = null;

export function getOgConfig(): OgConfig {
  if (cached) return cached;

  const network = (process.env.OG_NETWORK || "testnet") as OgNetwork;
  const d = network === "mainnet" ? MAINNET_PUBLIC : TESTNET_PUBLIC;

  cached = {
    network,
    rpcUrl: process.env.OG_RPC_URL || d.rpcUrl,
    storageIndexerUrl: process.env.OG_STORAGE_INDEXER || d.storageIndexerUrl,
    kvNodeUrl: process.env.OG_KV_NODE_URL || d.kvNodeUrl,
    privateKey: process.env.OG_PRIVATE_KEY || "",
    walletAddress: process.env.OG_WALLET_ADDRESS,
    model: process.env.OG_ROUTER_MODEL || "qwen-2.5-7b-instruct",
  };
  return cached;
}

export class OgConfigError extends Error {
  constructor(missing: string) {
    super(
      `0G config missing: ${missing}. Set it in packages/web/.env.local. ` +
        `See docs/0G-STACK.md for the full list.`,
    );
  }
}

export function requireSigner(cfg: OgConfig) {
  if (!cfg.privateKey) throw new OgConfigError("OG_PRIVATE_KEY");
}
