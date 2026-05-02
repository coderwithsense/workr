/**
 * Client-side wallet signing helper.
 *
 * Usage:
 *   const proof = await signWalletAction(signer, "post-job");
 *   // proof = { wallet, signature, signedAt }
 *   // Send proof alongside the request body.
 */

/** Build the canonical message string (must match server's buildMessage). */
function buildMessage(action: string, wallet: string, signedAt: number): string {
  return `workr:${action}:${wallet.toLowerCase()}:${signedAt}`;
}

export type WalletProof = {
  wallet: string;
  signature: string;
  signedAt: number;
};

/**
 * Ask the user's wallet (via ethers Signer) to sign a timestamped action
 * message. Returns the proof object to attach to API requests.
 */
export async function signWalletAction(
  signer: any, // ethers.Signer
  action: string,
): Promise<WalletProof> {
  const wallet = await signer.getAddress();
  const signedAt = Date.now();
  const message = buildMessage(action, wallet, signedAt);
  const signature = await signer.signMessage(message);
  return { wallet, signature, signedAt };
}
