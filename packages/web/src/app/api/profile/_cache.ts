/**
 * Per-process profile cache. Shared between /api/profile (GET) and
 * /api/profile/cache (POST).
 *
 * Why a cache? The public 0G KV indexer doesn't watch our profile stream id,
 * so a KV read-back of a freshly-written record returns 404. After the
 * browser successfully writes to chain, it POSTs the same JSON here so the
 * next GET hits this cache before falling through to the KV reader.
 *
 * The on-chain tx remains the source of truth — this is just a read-path
 * fast lane. Cache evaporates on server restart; for prod, swap the Map for
 * sqlite/redis.
 */

export type Profile = {
  walletAddress: string;
  name: string;
  telegram: string | null;
  skills: string[];
  updatedAt: string;
  iNFTTokenId: string | null;
  completedJobs: number;
  /** Last on-chain tx that produced this record. Useful for audit. */
  lastTxHash?: string;
};

export const profileCache = new Map<string, Profile>();

export function key(addr: string) {
  return addr.toLowerCase();
}
