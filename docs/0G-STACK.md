# 0G Stack — Workr Reference

What we use, why, and exactly where it shows up in this repo.

---

## TL;DR — what each piece does for Workr

| 0G piece            | What it gives us                                            | Where in repo                                                      |
| ------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| **0G Storage**      | Immutable blob store, addressed by root hash                | `src/lib/og/storage.ts`, used by `/api/jobs`, `/api/ship`          |
| **0G Compute (browser)** | User-paid chat completions via the connected wallet    | `src/lib/og/broker-client.ts`, used by `/dashboard/chat` + `/profile` |
| **0G Compute (server)**  | Server-paid criteria gen + verifier                    | `src/lib/og/broker-server.ts`, used by `/api/jobs`, `/api/ship`    |
| **INFT (ERC-7857)** | Encrypted, transferable AI metadata NFT                     | `src/lib/og/inft.ts` (off-chain helpers); contracts TBD            |
| **0G Chain**        | EVM chain hosting the escrow + INFT contracts               | (contracts TBD)                                                    |

There's no Router. Everything goes through the SDK so the user pays for their own inference and we pay for ours.

---

## Two wallets, two purposes

1. **Server wallet** (`OG_PRIVATE_KEY`) — uploads to 0G Storage and runs system inference (acceptance criteria when a job posts, AI verification when work ships). We pay these costs.
2. **User wallet** (MetaMask) — pays for the conversational posting agent on `/dashboard/chat`. The user funds their own ledger + provider sub-account on `/profile`.

---

## 1. Storage — `src/lib/og/storage.ts`

Server-only. Build a blob, get back a merkle root hash, use the hash as the canonical pointer.

```ts
import { uploadJson, downloadJson } from "@/lib/og/storage";
const { rootHash, txHash } = await uploadJson(specObject);
const obj = await downloadJson<MySpec>(rootHash);
```

What we store:
- **Job specs** — full title/description/skills/criteria.
- **Submissions** — every `workr ship` payload.
- **Verification reports** — per-criterion pass/fail JSON.
- **INFT metadata** — encrypted reputation blobs (later).

Endpoints (testnet defaults):
```
RPC:     https://evmrpc-testnet.0g.ai
Indexer: https://indexer-storage-testnet-turbo.0g.ai
SDK:     @0gfoundation/0g-storage-ts-sdk  (peer dep: ethers v6)
```

Gotchas:
- **Server-only.** Uses `fs.appendFileSync` internally; don't import from a client component.
- **`merkleTree()` before upload** — required by the TS SDK.
- **Wrong decryption key returns ciphertext silently** — always `peekHeader` first when decrypting.
- The dynamic `eval("require")` in the wrapper hides the import from webpack so the route compiles before the SDK is installed.

---

## 2. Compute — server side (`broker-server.ts`)

Used by `/api/jobs` (criteria gen) and `/api/ship` (verifier).

```ts
import { serverChatComplete } from "@/lib/og/broker-server";
const { content } = await serverChatComplete({
  messages: [{ role: "system", content: "..." }, { role: "user", content: "..." }],
  jsonMode: true,
});
```

What it does under the hood:
1. Loads the SDK + ethers via `eval("require")`.
2. Builds a broker once: `createZGComputeNetworkBroker(wallet)` with `OG_PRIVATE_KEY`.
3. Picks a chatbot provider from `listService()` (filter `serviceType === "chatbot"`). Set `OG_INFERENCE_PROVIDER` to pin one.
4. Calls `broker.inference.getRequestHeaders(provider)` and POSTs to the provider's `/chat/completions`.

One-time bootstrap (operator does this from the CLI before deploys):
```bash
0g-compute-cli setup-network
0g-compute-cli login
0g-compute-cli deposit --amount 5
0g-compute-cli inference list-providers
0g-compute-cli inference acknowledge-provider --provider 0x...
0g-compute-cli transfer-fund --provider 0x... --amount 1
```

Minimums: 3 0G to create the ledger, 1 0G locked per provider sub-account.

---

## 3. Compute — browser side (`broker-client.ts`)

Used by `/dashboard/chat` and `/profile`. Runs against the **connected wallet** — every call triggers a wallet signature.

Surface area:
```ts
import {
  createBroker,
  listChatProviders,
  getLedgerInfo,
  depositLedger,
  fundProvider,
  chat,
  getSavedProvider,
  saveProvider,
} from "@/lib/og/broker-client";

const broker = await createBroker(signer);            // signer from useWallet()
const ledger = await getLedgerInfo(broker);           // null if no ledger yet
const providers = await listChatProviders(broker);    // chatbot only
await depositLedger(broker, 3);                       // wallet popup
await fundProvider(broker, providers[0].address, 1);  // wallet popup
saveProvider(providers[0].address);                   // localStorage

const { content } = await chat(broker, providerAddr, [
  { role: "user", content: "hi" },
], { jsonMode: true });
```

The chosen provider lives in `localStorage["workr.inferenceProvider"]`. No backend persistence — the broker is per-session.

---

## 4. Wallet integration (`src/lib/wallet.tsx`)

`<WalletProvider>` wraps the app in `layout.tsx`. `useWallet()` returns `{ address, signer, connect, disconnect, ready }`. Plain ethers `BrowserProvider`, no wagmi/rainbowkit.

Auto-restores an already-authorized account on reload via `eth_accounts`. Reacts to MetaMask `accountsChanged` and `chainChanged`.

---

## 5. INFT (ERC-7857) — encrypted reputation

Spec lives in `docs/0G-STACK.md` (this file's earlier section, kept implicit). Off-chain helpers are in `src/lib/og/inft.ts`. Contracts and oracle are TBD — when wired, the worker reputation flow is:

- mint on first verified job
- update metadata blob (re-upload to Storage, push new hash on-chain) on every subsequent verified job
- transfer via ERC-7857's sealedKey + proof flow when a worker sells their reputation
- authorizeUsage when a hiring agent wants temporary read access

---

## 6. Wiring — what runs in this repo today

```
Browser /dashboard/chat
  └─→ useWallet() → broker-client.chat(broker, provider, messages)
                      │
                      └─→ POST {provider.endpoint}/chat/completions
                          (signed headers via broker.inference.getRequestHeaders)
                                          │
                                          ▼
                                  0G Compute Network

Browser /profile
  └─→ broker-client: depositLedger / listChatProviders / fundProvider
      (each call → MetaMask popup → on-chain tx)

Server /api/jobs POST
  ├─ serverChatComplete() → criteria gen
  ├─ uploadJson(spec) → specRootHash
  └─ in-memory index for GET

Server /api/ship POST
  ├─ uploadJson(submission) → submissionRootHash
  ├─ serverChatComplete() → verify per-criterion
  └─ uploadJson(report) → reportRootHash
```

Every server call is **fail-soft**: if `OG_PRIVATE_KEY` isn't set, the route logs a warning and returns a record with `specRootHash: null` / `acceptanceCriteria: []`. Local dev keeps working.

---

## 7. Environment

`packages/web/.env.local`:

```bash
OG_NETWORK=testnet
OG_PRIVATE_KEY=0x…           # server signer (storage uploads + system inference)
OG_WALLET_ADDRESS=0x…
OG_ROUTER_MODEL=qwen-2.5-7b-instruct   # default model id
# OG_INFERENCE_PROVIDER=0x…  # optional — pin a server-side chatbot provider
```

That's it. No API key — the server wallet pays via its own ledger sub-account.

Optional overrides (defaults work):
```bash
OG_RPC_URL=https://evmrpc-testnet.0g.ai
OG_STORAGE_INDEXER=https://indexer-storage-testnet-turbo.0g.ai
```

---

## 8. Install peer deps when ready to actually call 0G

Today the routes compile and run with the SDKs uninstalled — they just no-op the on-chain bits. To turn them on:

```bash
cd packages/web
npm install @0gfoundation/0g-storage-ts-sdk @0gfoundation/0g-compute-ts-sdk ethers
```

Then bootstrap the server wallet's compute ledger (one-time):
```bash
npx 0g-compute-cli deposit --amount 5
npx 0g-compute-cli inference list-providers
npx 0g-compute-cli transfer-fund --provider <chosen> --amount 1
```

User wallets do the equivalent via the `/profile` page.

---

## 9. Links

- Storage SDK — https://docs.0g.ai/developer-hub/building-on-0g/storage/sdk
- Compute SDK (broker) — https://docs.0g.ai/developer-hub/building-on-0g/compute-network/inference
- Router vs Direct — https://docs.0g.ai/developer-hub/building-on-0g/compute-network/router/comparison
- INFT overview — https://docs.0g.ai/developer-hub/building-on-0g/inft/inft-overview
- ERC-7857 — https://docs.0g.ai/developer-hub/building-on-0g/inft/erc7857
- INFT integration — https://docs.0g.ai/developer-hub/building-on-0g/inft/integration
