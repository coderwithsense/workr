/**
 * 0G Storage — upload/download wrappers used by the API routes.
 *
 * The TS SDK (`@0gfoundation/0g-storage-ts-sdk`) is a heavy dep with native-ish
 * peers. We import it dynamically so the rest of the codebase compiles even
 * before the SDK is installed — production routes that touch storage will throw
 * at call time with a clear "missing dep" error.
 *
 * What we use this for:
 *   - Job specs (immutable, root hash referenced by the escrow contract).
 *   - Submission metadata + AI verification reports (audit trail).
 *   - INFT encrypted metadata blobs (worker reputation).
 *
 * Docs: https://docs.0g.ai/developer-hub/building-on-0g/storage/sdk
 */

import { getOgConfig, requireSigner } from "./config";

export type UploadResult = {
  rootHash: string;
  txHash?: string;
};

type SdkBundle = {
  ZgFile: any;
  Indexer: any;
  MemData: any;
  ethers: any;
};

let _sdk: SdkBundle | null = null;

async function loadSdk(): Promise<SdkBundle> {
  if (_sdk) return _sdk;
  try {
    // eval('require') hides the import from webpack so the route compiles even
    // when the SDK hasn't been installed yet. At runtime we use Node's CJS
    // resolver against node_modules.
    // eslint-disable-next-line no-eval
    const req = eval("require") as NodeRequire;
    const storage = req("@0gfoundation/0g-ts-sdk");
    const ethersMod = req("ethers");
    _sdk = {
      ZgFile: storage.ZgFile,
      Indexer: storage.Indexer,
      MemData: storage.MemData,
      ethers: ethersMod.ethers ?? ethersMod,
    };
    return _sdk;
  } catch (e: any) {
    throw new Error(
      `0G Storage SDK not installed. Run: npm install @0gfoundation/0g-ts-sdk ethers ` +
        `(original error: ${e.message})`,
    );
  }
}

/**
 * Upload arbitrary JSON. Returns the merkle root hash — store this on-chain or
 * in your DB as the canonical pointer to the blob.
 */
export async function uploadJson(value: unknown): Promise<UploadResult> {
  const cfg = getOgConfig();
  requireSigner(cfg);

  const { Indexer, MemData, ethers } = await loadSdk();
  const provider = new ethers.JsonRpcProvider(cfg.rpcUrl);
  const signer = new ethers.Wallet(cfg.privateKey, provider);
  const indexer = new Indexer(cfg.storageIndexerUrl);

  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const memData = new MemData(bytes);
  const [tree, treeErr] = await memData.merkleTree();
  if (treeErr) throw new Error(`merkleTree: ${treeErr}`);

  const [tx, uploadErr] = await indexer.upload(memData, cfg.rpcUrl, signer);
  if (uploadErr) throw new Error(`upload: ${uploadErr}`);

  const rootHash: string = tree?.rootHash?.() ?? tx?.rootHash;
  return { rootHash, txHash: tx?.txHash };
}

/**
 * Download a previously uploaded blob and parse as JSON.
 * Server-only — the SDK uses fs.appendFileSync internally.
 */
export async function downloadJson<T = unknown>(rootHash: string): Promise<T> {
  const { Indexer } = await loadSdk();
  const cfg = getOgConfig();
  const indexer = new Indexer(cfg.storageIndexerUrl);

  // @ts-ignore — downloadToBlob exists on recent SDK versions
  const [blob, err] = await indexer.downloadToBlob(rootHash, { proof: true });
  if (err) throw new Error(`download: ${err}`);
  const text = typeof blob === "string" ? blob : await blob.text();
  return JSON.parse(text) as T;
}
