import { MongoClient, Db } from "mongodb";

const MONGODB_URI = process.env.MONGODB_URI!;
const DB_NAME = process.env.MONGODB_DB || "workr";

if (!MONGODB_URI) {
  console.warn("[mongo] MONGODB_URI not set — DB calls will fail at runtime.");
}

let _client: MongoClient | null = null;
let _db: Db | null = null;

/**
 * Returns a singleton MongoClient + Db.
 * Safe for Next.js hot-reload: caches on `globalThis` in dev.
 */
export async function getDb(): Promise<Db> {
  if (_db) return _db;

  // In dev, Next.js hot-reloads modules. Cache on globalThis to avoid
  // opening dozens of connections.
  const g = globalThis as any;
  if (g.__mongoClient) {
    _client = g.__mongoClient;
    _db = _client!.db(DB_NAME);
    return _db;
  }

  _client = new MongoClient(MONGODB_URI);
  await _client.connect();
  g.__mongoClient = _client;
  _db = _client.db(DB_NAME);
  return _db;
}

/** Shorthand: get the "jobs" collection. */
export async function jobsCollection() {
  const db = await getDb();
  return db.collection("jobs");
}

/** Shorthand: get the "profiles" collection. */
export async function profilesCollection() {
  const db = await getDb();
  return db.collection("profiles");
}
