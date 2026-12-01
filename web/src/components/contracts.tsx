"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts() {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Multisender (pay a list)", a.multisender],
    ["Drop factory (create airdrops)", a.factory],
    ["Fee vault", a.feeVault],
    [`$${SITE.brand.ticker} token`, a.token],
  ];
  const rules = [
    "Multisend never holds your tokens: they go from your wallet to each address in the same transaction. If one payment fails, the whole transaction is undone.",
    "Every airdrop is its own contract, funded with the full amount when it's created, so every listed wallet is covered.",
    "Only the listed wallet can receive its share. Anyone can submit a claim for it (useful for paying gas on someone's behalf), but the tokens always go to that wallet.",
    "After the claim period, only the drop's creator can take back what's left. Nobody else, including the team, can move a drop's funds.",
    "The team can change the flat fees (capped at 1 HYPE per multisend and 5 HYPE per drop). Fees go to the fee vault, and from there only to the treasury.",
  ];
  return (
    <Section id="contracts" index="04" title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
