import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Dropper does",
      body: (
        <p>
          Dropper sends HYPE or any token on Elysium (chain {ELYSIUM.id}) to many wallets at once. There are two ways: <b className="text-text">Multisend</b> pays a list right
          now, and <b className="text-text">Airdrop</b> locks the total in a contract that each listed wallet claims from.
        </p>
      ),
    },
    {
      id: "list",
      title: "The list",
      body: (
        <Bullets
          items={[
            <>One wallet per line: the address, then the amount in whole tokens (e.g. <span className="num">0xabc…, 250</span>). Commas, spaces, tabs or semicolons all work.</>,
            <>Paste it or upload a CSV. Lines starting with # are skipped. A wallet listed twice is merged into one line with the amounts added up.</>,
            <>Problems are shown line by line before anything is sent.</>,
          ]}
        />
      ),
    },
    {
      id: "multisend",
      title: "Multisend",
      body: (
        <Bullets
          items={[
            <>Up to {SITE.batchSize} wallets per transaction; longer lists are split and sent one transaction after another. If you stop part-way, the button carries on from the next transaction.</>,
            <>For a token, you approve the exact total first, then the tokens go straight from your wallet to each address. The contract never holds them.</>,
            <>If any payment in a transaction fails (for example, a contract that refuses HYPE), the whole transaction is undone, so nothing is half-sent.</>,
            <>A flat fee in HYPE per transaction.</>,
          ]}
        />
      ),
    },
    {
      id: "airdrop",
      title: "Airdrops",
      body: (
        <Bullets
          items={[
            <>Creating a drop deploys a small contract of its own and moves the full total into it. The list is fixed by a fingerprint (a Merkle root) stored in that contract.</>,
            <>You get a claim link. Each listed wallet opens it, connects, and claims its amount. Anyone can submit a claim for a wallet, but the tokens always go to that wallet.</>,
            <>Pick a claim period from 7 to 365 days. After it ends, you (and only you) can take back whatever wasn&apos;t claimed.</>,
            <>The site keeps the list so recipients can claim here; it only accepts a list that matches the drop&apos;s fingerprint. You can also download a claims file with every wallet&apos;s proof, so claims work without this site.</>,
            <>A flat fee in HYPE per drop. Tokens that take a fee on transfer aren&apos;t supported: the drop is refused rather than created short.</>,
          ]}
        />
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: <p>Fees are paid in HYPE and go to the fee vault, which sends them only to the treasury. ${t} is Dropper&apos;s token on Montra.</p>,
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Multisender", SITE.addresses.multisender],
            ["Drop factory", SITE.addresses.factory],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          Leaves are <span className="num">keccak256(bytes.concat(keccak256(abi.encode(index, account, amount))))</span> with sorted-pair hashing, the same as
          OpenZeppelin&apos;s StandardMerkleTree. Claim with <span className="num">claim(index, account, amount, proof)</span> on the drop. New drops are announced by the
          factory&apos;s <span className="num">DropCreated</span> event.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>Paste a list of wallets and amounts. Pay them all now with Multisend, or lock the total in an airdrop they claim from a link.</p>}
      sections={sections}
    />
  );
}
