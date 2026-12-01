"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { isAddress, type Address } from "viem";
import { useAccount, usePublicClient, useReadContracts, useWriteContract } from "wagmi";
import { ELYSIUM } from "@/config/site";
import { dropAbi, erc20Abi } from "@/lib/abis";
import { HYPE } from "@/lib/asset";
import { explorerAddress, explorerTx } from "@/lib/chain";
import { amount, short } from "@/lib/format";
import { explain, useNow, useReadyWallet } from "@/lib/hooks";
import type { ClaimInfo } from "@/lib/types";
import { Stat } from "./ui";

const date = (t: number) => (t ? `${new Date(t * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC` : "—");

function left(s: number) {
  if (s <= 0) return "ended";
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  return d > 0 ? `${d}d ${h}h left` : `${h}h ${Math.floor((s % 3600) / 60)}m left`;
}

/** One drop: what it holds, and the claim for the connected (or any typed) wallet. */
export function ClaimView({ drop }: { drop: Address }) {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const now = useNow();
  const { address } = useAccount();
  const { ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const [other, setOther] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; tx?: string } | null>(null);

  const d = { address: drop, abi: dropAbi, chainId: ELYSIUM.id } as const;
  const info = useReadContracts({
    allowFailure: true,
    contracts: [
      { ...d, functionName: "token" },
      { ...d, functionName: "total" },
      { ...d, functionName: "claimed" },
      { ...d, functionName: "deadline" },
      { ...d, functionName: "creator" },
    ],
    query: { refetchInterval: 15_000 },
  });
  const token = info.data?.[0]?.result as Address | undefined;
  const total = info.data?.[1]?.result as bigint | undefined;
  const claimed = info.data?.[2]?.result as bigint | undefined;
  const deadline = Number((info.data?.[3]?.result as bigint | undefined) ?? 0n);
  const creator = info.data?.[4]?.result as Address | undefined;
  const isHype = token === HYPE;
  const meta = useReadContracts({
    allowFailure: true,
    contracts: [
      { address: token ?? HYPE, abi: erc20Abi, functionName: "symbol", chainId: ELYSIUM.id },
      { address: token ?? HYPE, abi: erc20Abi, functionName: "decimals", chainId: ELYSIUM.id },
    ],
    query: { enabled: !!token && !isHype },
  });
  const symbol = isHype ? "HYPE" : ((meta.data?.[0]?.result as string | undefined) ?? "");
  const decimals = isHype ? 18 : ((meta.data?.[1]?.result as number | undefined) ?? 18);

  const who = (isAddress(other) ? other : address) as Address | undefined;
  const claim = useQuery<ClaimInfo>({
    queryKey: ["claim", drop, who],
    enabled: !!who && !!token,
    queryFn: async () => {
      const r = await fetch(`/api/drops/${drop}?account=${who}`, { cache: "no-store" });
      if (!r.ok) throw new Error("claim");
      return r.json();
    },
  });

  const notADrop = info.isFetched && !token;
  const ended = deadline > 0 && now > deadline;
  const c = claim.data;

  const run = async (label: string, write: () => Promise<`0x${string}`>, done: string) => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      setBusy(`${label}: confirm in wallet…`);
      const hash = await write();
      setBusy(`${label}…`);
      await pc!.waitForTransactionReceipt({ hash });
      setMsg({ text: done, tx: hash });
      await Promise.all([info.refetch(), claim.refetch(), qc.invalidateQueries({ queryKey: ["drops"] })]);
    } catch (e) {
      setMsg({ text: explain(e) });
    } finally {
      setBusy(null);
    }
  };

  const doClaim = () =>
    c &&
    run(
      "Claiming",
      () => writeContractAsync({ ...d, functionName: "claim", args: [BigInt(c.index), c.account as Address, BigInt(c.amount), c.proof as `0x${string}`[]] }),
      `${amount(BigInt(c.amount), decimals)} ${symbol} sent to ${short(c.account)}.`,
    );
  const sweep = () => run("Taking back the rest", () => writeContractAsync({ ...d, functionName: "sweep" }), "What was left is back in your wallet.");

  if (notADrop)
    return (
      <div className="panel p-5">
        <p className="text-[15px]">This address isn&apos;t a Dropper airdrop on Elysium.</p>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-[24px] font-semibold tracking-tight sm:text-[30px]">
            Claim <span className="text-gold">{symbol || "…"}</span>
          </h1>
          <a href={explorerAddress(drop)} target="_blank" rel="noreferrer" className="num text-[11.5px] text-sea hover:underline">
            {short(drop)} ↗
          </a>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Stat label="In the drop" accent="gold" value={total != null ? amount(total, decimals) : "—"} sub={symbol || " "} />
          <Stat label="Claimed" value={claimed != null ? amount(claimed, decimals) : "—"} sub={total ? `${((Number(claimed ?? 0n) / Number(total)) * 100).toFixed(1)}%` : " "} />
          <Stat label="Claim period" accent="sea" value={deadline ? left(deadline - now) : "—"} sub={deadline ? `until ${date(deadline)}` : " "} />
          <Stat label="Created by" value={creator ? short(creator) : "—"} />
        </div>
      </div>

      <div className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label">Wallet</span>
          <input
            value={other}
            onChange={(e) => (setOther(e.target.value.trim()), setMsg(null))}
            placeholder={address ? `${short(address)} (connected) · or check another 0x…` : "connect, or paste a wallet 0x…"}
            spellCheck={false}
            className="num h-10 min-w-0 flex-1 border border-line bg-panel-2 px-3 text-[13px] outline-none focus:border-gold/60"
          />
        </div>
        <div className="mt-4">
          {!who ? (
            <p className="text-[14px] text-muted">Connect your wallet to see your allocation.</p>
          ) : claim.isLoading ? (
            <p className="text-[14px] text-muted">Checking…</p>
          ) : claim.isError ? (
            <p className="text-[14px] text-amber">Couldn&apos;t check right now. Try again in a moment.</p>
          ) : !c ? (
            <p className="text-[14px] text-muted">{short(who)} isn&apos;t on this drop&apos;s list (or the creator hasn&apos;t shared the list with this site).</p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <b className="num text-[22px] text-gold">
                  {amount(BigInt(c.amount), decimals)} {symbol}
                </b>
                <p className="num mt-1 text-[12px] text-muted">for {short(c.account)}</p>
              </div>
              {c.claimed ? (
                <span className="chip border-sea/50 text-sea">claimed</span>
              ) : ended ? (
                <span className="chip text-muted">claim period ended</span>
              ) : (
                <button onClick={() => void doClaim()} disabled={!!busy} className="btn btn-gold h-11">
                  {busy ?? "Claim"}
                </button>
              )}
            </div>
          )}
        </div>
        {address && creator && address.toLowerCase() === creator.toLowerCase() && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-[13px] text-soft">
            <span>You created this drop. {ended ? "The claim period is over: you can take back what's left." : `After ${date(deadline)} you can take back what's left.`}</span>
            <button onClick={() => void sweep()} disabled={!ended || !!busy} className="btn">
              Take back the rest
            </button>
          </div>
        )}
        {msg && (
          <p className="num mt-3 text-[12.5px] text-soft">
            {msg.text}{" "}
            {msg.tx && (
              <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
                tx ↗
              </a>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
