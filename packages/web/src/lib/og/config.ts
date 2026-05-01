/**
 * Server-side 0G config. The browser never imports this — it has its own
 * config via the connected wallet.
 *
 * What this is for:
 *   - Storage uploads (job specs, audit trail). Server signer pays the fee.
 *   - AI verification of /ship submissions. Server signer pays the fee.
 *
 * What this is NOT for:
 *   - The user-facing chat agent. That runs in the browser, signed by the
 *     connected wallet. See src/lib/og/inference-client.ts.
 */

export type OgNetwork = "testnet" | "mainnet";

export type OgConfig = {
  network: OgNetwork;
  rpcUrl: string;
  storageIndexerUrl: string;
  /** Server signer for storage + verifier. */
  privateKey: string;
  walletAddress?: string;
  /** Default chat model id (also exposed to the browser via NEXT_PUBLIC_*). */
  model: string;
};

const DEFAULTS: Record<OgNetwork, Pick<OgConfig, "rpcUrl" | "storageIndexerUrl">> = {
  testnet: {
    rpcUrl: "https://evmrpc-testnet.0g.ai",
    storageIndexerUrl: "https://indexer-storage-testnet-turbo.0g.ai",
  },
  mainnet: {
    rpcUrl: "https://evmrpc.0g.ai",
    storageIndexerUrl: "https://indexer-storage.0g.ai",
  },
};

let cached: OgConfig | null = null;

export function getOgConfig(): OgConfig {
  if (cached) return cached;

  const network = (process.env.OG_NETWORK || "testnet") as OgNetwork;
  const d = DEFAULTS[network] ?? DEFAULTS.testnet;

  cached = {
    network,
    rpcUrl: process.env.OG_RPC_URL || d.rpcUrl,
    storageIndexerUrl: process.env.OG_STORAGE_INDEXER || d.storageIndexerUrl,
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
