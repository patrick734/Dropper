# Dropper ($DROP)

Token distribution on **Elysium mainnet** (chain 99901). Paste a list of wallets and amounts, then either pay them all
now (**Multisend**) or lock the total in an **airdrop** each wallet claims from a link you share.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `DropMultisender`, `DropFactory`, `MerkleDrop`, `DropFeeVault`, tests, deploy and verify scripts |
| `web/` | Next.js site: multisend, create an airdrop, claim pages, recent drops, docs |
| `brand/` | Token image, X profile picture and banner |

## The contracts

- **DropMultisender** pays up to 500 wallets per transaction. `sendHype` takes exactly the total plus the fee;
  `sendToken` moves tokens straight from the sender to each wallet (the contract never holds them). If any single
  payment fails, the whole transaction reverts. A flat fee in HYPE per transaction (default 0.02, capped at 1).
- **DropFactory** creates airdrops. Each one is a `MerkleDrop` clone funded with the full total when it's created
  (fee-on-transfer tokens are refused rather than created short). Claim period 1–730 days. A flat fee in HYPE per
  drop (default 0.1, capped at 5). Emits `DropCreated` for the feed.
- **MerkleDrop** holds one drop. `claim(index, account, amount, proof)` can be sent by anyone and always pays the
  listed wallet; each index claims once. After the deadline only the creator can `sweep` what's left. Leaves are
  `keccak256(bytes.concat(keccak256(abi.encode(index, account, amount))))` with sorted-pair hashing (OpenZeppelin
  style). The implementation itself can never be initialized.
- **DropFeeVault** collects fees; anyone can call `withdraw`, which sends them only to the treasury.

The owner can change the two fees within their caps and the vault's treasury, and nothing else. Nobody but a drop's
creator can move a drop's funds, and only after its deadline.

## The site

- Lists are parsed in the browser (address and amount per line, CSV upload, duplicates merged, errors by line).
- Multisend splits long lists into batches of `SITE.batchSize` (300) and resumes from the next batch if stopped.
- When an airdrop is created, the site stores its list (`POST /api/drops`) only if the list's root equals the root the
  drop holds on-chain. The claim page (`/claim/<drop>`) asks `GET /api/drops/<drop>?account=` for that wallet's
  amount and proof. The creator can also download a claims file with every proof, so claims work without the site.
- Storage: Upstash Redis when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, otherwise a local
  `.data/` folder (fine for a VPS, not for Vercel).
- `ELYSIUM_RPC_URL` (server) and `NEXT_PUBLIC_ELYSIUM_RPC_URL` (browser) override the public RPC.

## Tests

```bash
cd contracts && npm install && forge test        # 12 tests incl. a fuzz test; MerkleCompat runs with web/scripts/check-merkle.ts output
cd ../web && npm install && npm run typecheck && npm run build
```

The site was also tested end to end on a local chain: HYPE and token multisends, a token airdrop, a claim from a
second wallet, a wallet that isn't on the list, and the recent-drops feed.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url elysium --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `MULTISEND_FEE`, `DROP_FEE` (wei).
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <multisender> <factory> <implementation>` (the deploy log prints
   all four).
3. **Fill in `web/src/config/site.ts`**: `multisender`, `factory`, `feeVault`, `deployBlock`; put the site on Vercel
   (root `web`) with the Upstash variables set.
4. **After $DROP launches**: set `addresses.token`, and point the vault's treasury wherever fees should go.
