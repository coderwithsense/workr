# workr

> AI-verified work marketplace for blockchain. Post jobs, ship work, get paid when AI confirms delivery.

Built for ETHGlobal Open Agents 2026 · Powered by 0G Chain, 0G Storage, 0G Compute, iNFT (ERC-7857)

---

## Structure

```
workr/
├── packages/
│   ├── cli/          # npm package — workr CLI for workers
│   └── web/          # Next.js app — UI for clients + API routes
└── package.json      # monorepo root
```

---

## Quick Start

### Web App

```bash
cd packages/web
npm install
npm run dev
# → http://localhost:3000
```

### CLI

```bash
cd packages/cli
npm install
node src/index.js profile setup   # setup your profile
node src/index.js list             # browse open jobs
node src/index.js ship JOB001 --url https://github.com/you/repo
```

Or install globally (after publish):
```bash
npm install -g workr
workr profile setup
workr list
workr ship JOB001 --url https://github.com/you/repo
```

---

## API Routes (Next.js)

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/jobs` | List open jobs (filter by `?skills=solidity,frontend`) |
| POST | `/api/jobs` | Post a new job |
| POST | `/api/ship` | Submit a deliverable for AI verification |
| GET | `/api/ship?jobId=X` | Get submissions for a job |
| POST | `/api/profile` | Create or update worker profile |
| GET | `/api/profile?wallet=0x...` | Get profile by wallet |

---

## CLI Commands

```bash
workr list                          # jobs matching your skills
workr list --all                    # all open jobs
workr list --skills solidity,audit  # filter manually

workr ship <job-id> --url <url>     # submit via repo/live link
workr ship <job-id> --file <path>   # submit via file

workr profile setup                 # first-time setup
workr profile view                  # view current profile
workr profile update                # update profile
```

---

## 0G Integration (TODO)

- [ ] `0G Storage Log` — immutable job specs + submission audit trail
- [ ] `0G Storage KV` — real-time job progress + worker coordination
- [ ] `0G Compute` — AI acceptance criteria generation + delivery verification
- [ ] `0G Chain` — escrow smart contract (lock + auto-release on verification)
- [ ] `iNFT (ERC-7857)` — worker reputation NFT, updated on every verified completion

---

## Environment Variables

```bash
# packages/web/.env.local
NEXT_PUBLIC_APP_URL=http://localhost:3000

# packages/cli (via env or workr config)
WORKR_API_URL=http://localhost:3000
```
