import { concat, encodeAbiParameters, getAddress, isAddress, keccak256, parseUnits, type Address, type Hex } from "viem";

/** One recipient: their position in the list, wallet and amount (smallest units). */
export type Entry = { index: number; account: Address; amount: bigint };

/**
 * The leaf MerkleDrop checks: keccak256(bytes.concat(keccak256(abi.encode(index, account, amount)))), the same
 * double hash OpenZeppelin's StandardMerkleTree uses.
 */
export function leaf(e: Entry): Hex {
  return keccak256(keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "address" }, { type: "uint256" }], [BigInt(e.index), e.account, e.amount])));
}

/** Sorted-pair hash, as OpenZeppelin's MerkleProof does it. */
function pair(a: Hex, b: Hex): Hex {
  return BigInt(a) < BigInt(b) ? keccak256(concat([a, b])) : keccak256(concat([b, a]));
}

/** All the tree's layers, leaves first. An odd node at the end of a layer moves up unchanged. */
export function layers(entries: Entry[]): Hex[][] {
  if (!entries.length) throw new Error("The list is empty.");
  const out: Hex[][] = [entries.map(leaf)];
  while (out[out.length - 1].length > 1) {
    const prev = out[out.length - 1];
    const next: Hex[] = [];
    for (let i = 0; i < prev.length; i += 2) next.push(i + 1 < prev.length ? pair(prev[i], prev[i + 1]) : prev[i]);
    out.push(next);
  }
  return out;
}

export function root(entries: Entry[]): Hex {
  const l = layers(entries);
  return l[l.length - 1][0];
}

export function proof(entries: Entry[], index: number): Hex[] {
  const l = layers(entries);
  const p: Hex[] = [];
  let i = index;
  for (let d = 0; d < l.length - 1; d++) {
    const sib = i ^ 1;
    if (sib < l[d].length) p.push(l[d][sib]);
    i = Math.floor(i / 2);
  }
  return p;
}

/**
 * Reads "address, amount" lines (comma, space or tab separated; amounts in whole tokens). Duplicate wallets are merged.
 * Returns the entries and a list of problems by line.
 */
export function parseList(text: string, decimals: number): { entries: Entry[]; errors: string[]; total: bigint } {
  const errors: string[] = [];
  const merged = new Map<string, bigint>();
  const order: string[] = [];
  text.split(/\r?\n/).forEach((raw, n) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const [a, v] = line.split(/[\s,;]+/);
    if (!a || !isAddress(a)) return errors.push(`Line ${n + 1}: "${a ?? ""}" isn't an address.`);
    let amount: bigint;
    try {
      amount = parseUnits(v ?? "", decimals);
    } catch {
      return errors.push(`Line ${n + 1}: "${v ?? ""}" isn't an amount.`);
    }
    if (amount <= 0n) return errors.push(`Line ${n + 1}: the amount must be above zero.`);
    const key = getAddress(a);
    if (!merged.has(key)) order.push(key);
    merged.set(key, (merged.get(key) ?? 0n) + amount);
  });
  const entries = order.map((account, index) => ({ index, account: account as Address, amount: merged.get(account)! }));
  return { entries, errors, total: entries.reduce((s, e) => s + e.amount, 0n) };
}
