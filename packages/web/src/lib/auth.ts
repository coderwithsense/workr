/**
 * Wallet signature verification utilities.
 *
 * Flow:
 *   1. Client calls `signWalletAction(signer, action)` to get a timestamped
 *      signature.
 *   2. Client sends `{ wallet, signature, signedAt }` alongside the request body.
 *   3. Server calls `verifyWalletSignature(wallet, signature, signedAt, action)`
 *      to confirm:
 *        a. The signature was produced by the private key of `wallet`.
 *        b. The signature is not older than MAX_AGE_MS (5 minutes).
 *
 * The signed message format is deterministic:
 *   `workr:${action}:${wallet}:${signedAt}`
 */

import { verifyMessage } from "ethers";

const MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes

/** Build the canonical message string. */
export function buildMessage(action: string, wallet: string, signedAt: number): string {
  return `workr:${action}:${wallet.toLowerCase()}:${signedAt}`;
}

/**
 * Server-side: verify that `signature` was produced by `wallet` for the given
 * action, and that the timestamp is recent enough.
 *
 * Returns `{ ok: true }` or `{ ok: false, reason: string }`.
 */
export function verifyWalletSignature(
  wallet: string,
  signature: string,
  signedAt: number,
  action: string,
): { ok: true } | { ok: false; reason: string } {
  // 1. Check timestamp freshness
  const age = Date.now() - signedAt;
  if (age > MAX_AGE_MS) {
    return { ok: false, reason: `signature expired (${Math.round(age / 1000)}s old, max ${MAX_AGE_MS / 1000}s)` };
  }
  if (age < -30_000) {
    // Allow 30s of clock skew into the future, but nothing more.
    return { ok: false, reason: "signature timestamp is in the future" };
  }

  // 2. Recover the signer address from the signature
  const message = buildMessage(action, wallet, signedAt);
  let recovered: string;
  try {
    recovered = verifyMessage(message, signature);
  } catch (e: any) {
    return { ok: false, reason: `invalid signature: ${e.message}` };
  }

  // 3. Compare addresses (case-insensitive)
  if (recovered.toLowerCase() !== wallet.toLowerCase()) {
    return { ok: false, reason: "signature does not match wallet" };
  }

  return { ok: true };
}
