/**
 * INFT (ERC-7857) helpers — types + encoding only, for now.
 *
 * Workr uses INFTs as worker reputation tokens:
 *   - mint  → on first verified completion
 *   - update → on every subsequent completion (new metadata hash + URI)
 *   - transfer → workers can sell/transfer their reputation (sealed re-encryption)
 *   - authorizeUsage → grant temporary read access to a hiring agent
 *
 * The on-chain calls live in the Solidity contracts (not in this repo yet).
 * This file just builds the metadata blob, hashes it, and returns the args the
 * caller will pass to `mint` / `transfer` / etc.
 *
 * Docs:
 *   https://docs.0g.ai/developer-hub/building-on-0g/inft/inft-overview
 *   https://docs.0g.ai/developer-hub/building-on-0g/inft/erc7857
 *   https://docs.0g.ai/developer-hub/building-on-0g/inft/integration
 */

import { uploadJson } from "./storage";

export type ReputationMetadata = {
  schemaVersion: "workr-rep-v1";
  walletAddress: string;
  workerName: string;
  /** Job ids, in completion order. */
  completedJobs: string[];
  /** Verifier-reported pass rate. */
  passRate: number;
  skillTags: string[];
  /** Last update — ms since epoch. */
  updatedAt: number;
};

export type MintArgs = {
  to: string;
  encryptedURI: string;
  metadataHash: `0x${string}`;
};

/**
 * Encrypt a reputation blob, upload to 0G Storage, return the args ERC-7857
 * `mint(to, encryptedURI, metadataHash)` expects.
 *
 * For v0 we upload PLAINTEXT — encryption happens on-chain via the oracle's
 * sealedKey flow. The encryption layer wires in once we deploy the oracle
 * contract; the metadataHash is what the contract verifies on transfer.
 */
export async function buildMintArgs(
  to: string,
  meta: ReputationMetadata,
): Promise<MintArgs> {
  const { rootHash } = await uploadJson(meta);
  const metadataHash = await keccak256Json(meta);
  return {
    to,
    encryptedURI: `0g://${rootHash}`,
    metadataHash,
  };
}

async function keccak256Json(value: unknown): Promise<`0x${string}`> {
  // eval('require') keeps webpack from resolving ethers at build time;
  // see storage.ts for the same trick.
  // eslint-disable-next-line no-eval
  const req = eval("require") as NodeRequire;
  const ethersMod = req("ethers");
  const ethers = ethersMod.ethers ?? ethersMod;
  const json = JSON.stringify(value);
  return ethers.keccak256(ethers.toUtf8Bytes(json)) as `0x${string}`;
}
