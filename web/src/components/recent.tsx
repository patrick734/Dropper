"use client";

import Link from "next/link";
import { IS_LIVE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { amount, short } from "@/lib/format";
import { useDrops, useNow } from "@/lib/hooks";
import { Section } from "./ui";

/** The latest airdrops created through the factory. */
export function Recent() {
  const { data, isError } = useDrops();
  const now = useNow();
  return (
    <Section id="recent" index="03" title="Recent drops">
      {!IS_LIVE ? (
        <p className="text-sm text-muted">New airdrops show here once Dropper is live.</p>
      ) : isError ? (
        <p className="text-sm text-amber">Couldn&apos;t read Elysium right now.</p>
      ) : !data ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : !data.length ? (
        <p className="text-sm text-muted">No airdrops yet.</p>
      ) : (
        <div className="divide-y divide-line border border-line">
          {data.map((d) => {
            const pct = Number(d.total) ? (Number(BigInt(d.claimed) * 1000n / BigInt(d.total)) / 10).toFixed(1) : "0";
            const open = now <= d.deadline;
            return (
              <div key={d.drop} className="num flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-2.5 text-[12.5px]">
                <span className="flex items-baseline gap-3">
                  <b className="text-[14px] text-text">
                    {amount(BigInt(d.total), d.decimals)} <span className="text-gold">{d.symbol}</span>
                  </b>
                  <span className="text-muted">{d.recipients.toLocaleString("en-US")} wallets</span>
                </span>
                <span className="flex flex-wrap items-center gap-4 text-muted">
                  <span>{pct}% claimed</span>
                  <span className={open ? "text-sea" : ""}>{open ? "open" : "ended"}</span>
                  <a href={explorerAddress(d.creator)} target="_blank" rel="noreferrer" className="hover:text-sea">
                    by {short(d.creator)}
                  </a>
                  {d.listed ? (
                    <Link href={`/claim/${d.drop}`} className="text-gold hover:underline">
                      claim page →
                    </Link>
                  ) : (
                    <a href={explorerAddress(d.drop)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
                      contract ↗
                    </a>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}
