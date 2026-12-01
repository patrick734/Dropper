import "server-only";
import { erc20Abi as viemErc20, getAddress, parseAbiItem, type Address, type Hex } from "viem";
import { IS_LIVE, SITE } from "@/config/site";
import { dropAbi } from "./abis";
import { publicClient } from "./chain";
import { logsInChunks } from "./logs";
import { proof, root, type Entry } from "./merkle";
import { load, save } from "./store.server";
import type { ClaimInfo, DropInfo } from "./types";

const created = parseAbiItem(
  "event DropCreated(address indexed drop, address indexed creator, address indexed token, bytes32 merkleRoot, uint256 total, uint256 deadline, uint256 recipients)",
);
const ZERO = "0x0000000000000000000000000000000000000000";
type Stored = { entries: { account: string; amount: string }[] };
const key = (drop: string) => `dropper:list:${drop.toLowerCase()}`;

/**
 * Saves a drop's list so its recipients can claim on the site. Only accepted when the list's root equals the root the
 * drop holds on-chain, so nobody can attach a fake list to someone else's drop.
 */
export async function saveList(drop: Address, list: { account: string; amount: string }[]): Promise<void> {
  if (list.length === 0 || list.length > SITE.maxDropList) throw new Error(`Lists can hold 1–${SITE.maxDropList} wallets.`);
  const entries: Entry[] = list.map((e, index) => ({ index, account: getAddress(e.account), amount: BigInt(e.amount) }));
  const c = publicClient();
  const [onchain, factory] = await Promise.all([
    c.readContract({ address: drop, abi: dropAbi, functionName: "merkleRoot" }),
    c.readContract({ address: drop, abi: dropAbi, functionName: "factory" }),
  ]);
  if (factory.toLowerCase() !== (SITE.addresses.factory as string).toLowerCase()) throw new Error("That isn't a Dropper drop.");
  if (root(entries).toLowerCase() !== (onchain as Hex).toLowerCase()) throw new Error("This list doesn't match the drop's root.");
  await save<Stored>(key(drop), { entries: entries.map((e) => ({ account: e.account, amount: e.amount.toString() })) });
}

/** A wallet's entry in a drop, with its proof and whether it's been claimed. */
export async function claimFor(drop: Address, account: Address): Promise<ClaimInfo> {
  const s = await load<Stored>(key(drop));
  if (!s) return null;
  const entries: Entry[] = s.entries.map((e, index) => ({ index, account: getAddress(e.account), amount: BigInt(e.amount) }));
  const mine = entries.find((e) => e.account.toLowerCase() === account.toLowerCase());
  if (!mine) return null;
  const claimed = await publicClient().readContract({ address: drop, abi: dropAbi, functionName: "isClaimed", args: [BigInt(mine.index)] });
  return { index: mine.index, account: mine.account, amount: mine.amount.toString(), proof: proof(entries, mine.index), claimed };
}

export async function hasList(drop: string) {
  return Boolean(await load<Stored>(key(drop)));
}

let cache: { at: number; value: DropInfo[] } | null = null;

/** The latest drops from the factory's events (cached 30s). */
export async function recentDrops(): Promise<DropInfo[]> {
  if (!IS_LIVE) return [];
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const c = publicClient();
  const latest = await c.getBlockNumber();
  const logs = (
    await logsInChunks(BigInt(SITE.addresses.deployBlock || 0), latest, (a, b) =>
      c.getLogs({ address: SITE.addresses.factory as Address, event: created, fromBlock: a, toBlock: b }),
    )
  )
    .slice(-20)
    .reverse();
  const value: DropInfo[] = [];
  for (const l of logs) {
    const token = l.args.token!;
    const drop = l.args.drop!;
    const [symbol, decimals, claimed] = await Promise.all([
      token === ZERO ? "HYPE" : c.readContract({ address: token, abi: viemErc20, functionName: "symbol" }).catch(() => "?"),
      token === ZERO ? 18 : c.readContract({ address: token, abi: viemErc20, functionName: "decimals" }).then(Number).catch(() => 18),
      c.readContract({ address: drop, abi: dropAbi, functionName: "claimed" }).catch(() => 0n),
    ]);
    value.push({
      drop,
      creator: l.args.creator!,
      token,
      symbol,
      decimals,
      total: String(l.args.total),
      claimed: String(claimed),
      deadline: Number(l.args.deadline),
      recipients: Number(l.args.recipients),
      txHash: l.transactionHash!,
      listed: await hasList(drop),
    });
  }
  cache = { at: Date.now(), value };
  return value;
}
