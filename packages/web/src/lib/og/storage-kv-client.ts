"use client";

/**
 * Browser-side 0G Storage KV.
 *
 * Writes are signed by the user's connected wallet (MetaMask popup).
 * Reads hit the public KV node — no signature required.
 *
 * Why a separate file from storage-kv.ts? Different runtimes:
 *   - storage-kv.ts uses eval('require') for Node-only paths.
 *   - this file uses dynamic import() so webpack handles bundling for the
 *     browser (with the Node-fallback shims in next.config.mjs).
 *
 * Stream ids are shared between the two — see PROFILE_STREAM_ID below.
 */

import { OG_PUBLIC } from "./config";

/**
 * Stream id for worker profiles. Bumping the suffix is how we'd schema-migrate.
 * Mirror this constant from storage-kv.ts (server) — both must match.
 */
export const PROFILE_STREAM_ID =
  "0xcd3720dfae28ed3b8af53bddf8f5fa73f0d894881ae22108dc3b0ad35723602f";

let _sdk: any = null;
async function loadSdk() {
  if (_sdk) return _sdk;
  try {
    _sdk = await import("@0gfoundation/0g-ts-sdk");
  } catch (e: any) {
    throw new Error(
      `0G Storage SDK not installed. Run: npm install @0gfoundation/0g-ts-sdk ` +
        `(orig: ${e.message})`,
    );
  }
  return _sdk;
}

function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

/**
 * Write a JSON value to KV using the connected wallet as signer.
 * Triggers a MetaMask popup. Returns the tx + root hash on success.
 */
export async function kvSetClient(
  signer: any,
  streamId: string,
  key: string,
  valueJson: unknown,
): Promise<{ txHash: string; rootHash: string }> {
  const sdk = await loadSdk();
  const { Indexer, Batcher, getFlowContract } = sdk;

  const indexer = new Indexer(OG_PUBLIC.storageIndexerUrl);
  const [nodes, nodeErr] = await indexer.selectNodes(1);
  if (nodeErr) throw new Error(`selectNodes: ${nodeErr.message ?? nodeErr}`);
  if (!nodes?.length) throw new Error("no storage nodes available");

  // The flow contract address comes from the storage node — there's no
  // public constant for it, the indexer is the source of truth.
  const status = await nodes[0].getStatus();
  const flowAddr = status?.networkIdentity?.flowAddress;
  if (!flowAddr) throw new Error("could not resolve flow contract from indexer");
  const flow = getFlowContract(flowAddr, signer);

  const batcher = new Batcher(1, nodes, flow, OG_PUBLIC.rpcUrl);
  batcher.streamDataBuilder.set(
    streamId,
    utf8(key),
    utf8(JSON.stringify(valueJson)),
  );

  const [tx, err] = await batcher.exec();
  if (err) throw new Error(`kv set: ${err.message ?? err}`);
  return { txHash: tx.txHash, rootHash: tx.rootHash };
}

/**
 * Read a JSON value from KV. No signer needed.
 */
export async function kvGetClient<T = unknown>(
  streamId: string,
  key: string,
): Promise<T | null> {
  const sdk = await loadSdk();
  const { KvClient } = sdk;
  const client = new KvClient(OG_PUBLIC.kvNodeUrl);

  const value: any = await client.getValue(streamId, utf8(key));
  if (!value || !value.data) return null;

  try {
    // value.data is base64 — decode → utf8 → JSON
    const bin = atob(value.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const text = new TextDecoder().decode(bytes);
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
