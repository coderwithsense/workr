/**
 * 0G Storage — KV layer.
 *
 * Used for mutable per-wallet records. Today: worker profiles.
 *
 * Read path uses a public KV node URL. Write path goes through the indexer's
 * storage nodes via the Batcher, signed by our server key (same wallet that
 * pays for job-spec uploads).
 *
 * One stream id per record class — see PROFILE_STREAM_ID below.
 *
 * Docs: https://docs.0g.ai/developer-hub/building-on-0g/storage/sdk
 */

import { getOgConfig, requireSigner } from "./config";

/**
 * Stream id for worker profiles. Bumping the suffix is how we'd schema-migrate
 * (write to v2 going forward, leave v1 readable for old clients).
 */
export const PROFILE_STREAM_ID =
  "0xcd3720dfae28ed3b8af53bddf8f5fa73f0d894881ae22108dc3b0ad35723602f";

// KV node URL comes from the shared config (server-only here).

type Sdk = {
  Indexer: any;
  Batcher: any;
  KvClient: any;
  getFlowContract: any;
  ethers: any;
};

let _sdk: Sdk | null = null;
async function loadSdk(): Promise<Sdk> {
  if (_sdk) return _sdk;
  try {
    // eslint-disable-next-line no-eval
    const req = eval("require") as NodeRequire;
    const storage = req("@0gfoundation/0g-ts-sdk");
    const ethersMod = req("ethers");
    _sdk = {
      Indexer: storage.Indexer,
      Batcher: storage.Batcher,
      KvClient: storage.KvClient,
      getFlowContract: storage.getFlowContract,
      ethers: ethersMod.ethers ?? ethersMod,
    };
    return _sdk;
  } catch (e: any) {
    throw new Error(
      `0G Storage SDK not installed. Run: npm install @0gfoundation/0g-ts-sdk ethers ` +
        `(orig: ${e.message})`,
    );
  }
}

function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

/**
 * Write a key→value pair under the given stream. Returns the tx + root hash.
 */
export async function kvSet(
  streamId: string,
  key: string,
  valueJson: unknown,
): Promise<{ txHash: string; rootHash: string }> {
  const cfg = getOgConfig();
  requireSigner(cfg);

  const { Indexer, Batcher, getFlowContract, ethers } = await loadSdk();

  const provider = new ethers.JsonRpcProvider(cfg.rpcUrl);
  const signer = new ethers.Wallet(cfg.privateKey, provider);
  const indexer = new Indexer(cfg.storageIndexerUrl);

  const [nodes, nodeErr] = await indexer.selectNodes(1);
  if (nodeErr) throw new Error(`selectNodes: ${nodeErr.message ?? nodeErr}`);
  if (!nodes?.length) throw new Error("no storage nodes available");

  const status = await nodes[0].getStatus();
  const flowAddr = status?.networkIdentity?.flowAddress;
  if (!flowAddr) throw new Error("could not resolve flow contract from indexer");
  const flow = getFlowContract(flowAddr, signer);

  const batcher = new Batcher(1, nodes, flow, cfg.rpcUrl);
  batcher.streamDataBuilder.set(streamId, utf8(key), utf8(JSON.stringify(valueJson)));

  const [tx, err] = await batcher.exec();
  if (err) throw new Error(`kv set: ${err.message ?? err}`);
  return { txHash: tx.txHash, rootHash: tx.rootHash };
}

/**
 * Read a key from the given stream. Returns null if missing.
 *
 * The KV node returns base64-encoded `data`; we decode and JSON.parse.
 */
export async function kvGet<T = unknown>(
  streamId: string,
  key: string,
): Promise<T | null> {
  const { KvClient } = await loadSdk();
  const cfg = getOgConfig();
  const client = new KvClient(cfg.kvNodeUrl);

  // SDK signature: getValue(streamId: string, key: BytesLike). BytesLike
  // accepts a Uint8Array directly — the SDK handles wire encoding internally.
  // (The README's `ethers.encodeBase64(key)` example pre-double-encodes and
  // breaks reads of writes that used raw bytes — which is what kvSet does.)
  const value: any = await client.getValue(streamId, utf8(key));

  if (!value || !value.data) return null;

  try {
    // value.data is base64 — decode → utf8 → JSON
    const buf = Buffer.from(value.data, "base64");
    return JSON.parse(buf.toString("utf-8")) as T;
  } catch {
    return null;
  }
}
