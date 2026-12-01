/**
 * Prints a root and proofs from the site's tree builder (src/lib/merkle.ts) for a fixed 5-entry list, so
 * contracts/test/MerkleCompat.t.sol can check the contract accepts them:
 *   npx tsx scripts/check-merkle.ts
 */
import { keccak256, toBytes } from "viem";
import { privateKeyToAddress } from "viem/accounts";
import { proof, root, type Entry } from "../src/lib/merkle";

// Same wallets as Foundry's makeAddr("w0".."w4"): the address of private key keccak256(name).
const who = ["w0", "w1", "w2", "w3", "w4"].map((n) => privateKeyToAddress(keccak256(toBytes(n))));
const amounts = [100n, 250n, 50n, 600n, 7n].map((x) => x * 10n ** 18n);
const entries: Entry[] = who.map((account, index) => ({ index, account, amount: amounts[index] }));
console.log(`MK_ROOT=${root(entries)}`);
entries.forEach((e) => console.log(`MK_PROOF_${e.index}=${proof(entries, e.index).join(",")}`));
