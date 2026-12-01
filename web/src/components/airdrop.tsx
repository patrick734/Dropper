"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { parseEventLogs, type Address } from "viem";
import { usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { useAsset } from "@/lib/asset";
import { erc20Abi, factoryAbi } from "@/lib/abis";
import { explorerTx } from "@/lib/chain";
import { amount } from "@/lib/format";
import { explain, useReadyWallet } from "@/lib/hooks";
import { parseList, proof, root, type Entry } from "@/lib/merkle";
import { AssetField, ListField, Problems } from "./asset-field";
import { Section, Stat } from "./ui";

const DAYS = [7, 30, 90, 180, 365];

/** Saves the list with every wallet's proof, so claims work even without this site. */
function download(drop: string, token: string, entries: Entry[]) {
  const r = root(entries);
  const body = {
    drop,
    chainId: ELYSIUM.id,
    token,
    merkleRoot: r,
    claims: entries.map((e) => ({ index: e.index, account: e.account, amount: e.amount.toString(), proof: proof(entries, e.index) })),
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(body, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `dropper-${drop.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

async function publish(drop: string, entries: Entry[]) {
  const r = await fetch("/api/drops", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ drop, entries: entries.map((e) => ({ account: e.account, amount: e.amount.toString() })) }),
  });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || "Couldn't save the list.");
}

/** Set up an airdrop: the full amount is locked in its own contract and each wallet claims its share. */
export function Airdrop() {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { address, ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const [tokenInput, setTokenInput] = useState("");
  const [text, setText] = useState("");
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [made, setMade] = useState<{ drop: string; tx: string; entries: Entry[]; token: string; saved: boolean } | null>(null);

  const asset = useAsset(tokenInput);
  const parsed = useMemo(() => (text.trim() && asset.ready ? parseList(text, asset.decimals) : null), [text, asset.ready, asset.decimals]);
  const fc = { address: SITE.addresses.factory as Address, abi: factoryAbi, chainId: ELYSIUM.id } as const;
  const fee = useReadContract({ ...fc, functionName: "fee", query: { enabled: IS_LIVE } }).data as bigint | undefined;
  const total = parsed?.total ?? 0n;
  const tooBig = (parsed?.entries.length ?? 0) > SITE.maxDropList;
  const short = asset.balance != null && (asset.isHype ? asset.balance < total + (fee ?? 0n) : asset.balance < total);
  const canCreate = IS_LIVE && !!parsed && parsed.entries.length > 0 && parsed.errors.length === 0 && !tooBig && fee != null && !busy;

  const create = async () => {
    if (!parsed || fee == null) return;
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      const entries = parsed.entries;
      const r = root(entries);
      if (!asset.isHype) {
        const allowed = await pc!.readContract({ address: asset.token, abi: erc20Abi, functionName: "allowance", args: [address!, fc.address] });
        if (allowed < total) {
          setBusy(`Approve ${asset.symbol} in your wallet…`);
          const h = await writeContractAsync({ address: asset.token, abi: erc20Abi, functionName: "approve", args: [fc.address, total], chainId: ELYSIUM.id });
          setBusy("Approving…");
          await pc!.waitForTransactionReceipt({ hash: h });
        }
      }
      setBusy("Create the drop: confirm in wallet…");
      const hash = await writeContractAsync({
        ...fc,
        functionName: "createDrop",
        args: [asset.token, r, total, BigInt(days * 86400), BigInt(entries.length)],
        value: asset.isHype ? total + fee : fee,
      });
      setBusy("Creating…");
      const receipt = await pc!.waitForTransactionReceipt({ hash });
      const ev = parseEventLogs({ abi: factoryAbi, logs: receipt.logs, eventName: "DropCreated" })[0];
      if (!ev) throw new Error("The drop wasn't created.");
      const drop = ev.args.drop;
      const m = { drop, tx: hash, entries, token: asset.token, saved: false };
      setMade(m);
      setBusy("Saving the list for claims…");
      try {
        await publish(drop, entries);
        setMade({ ...m, saved: true });
      } catch (e) {
        setMsg(`The drop is live, but the list didn't save: ${explain(e)} Try again below, or keep the claims file.`);
      }
      void qc.invalidateQueries({ queryKey: ["drops"] });
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const retry = async () => {
    if (!made) return;
    setMsg(null);
    setBusy("Saving…");
    try {
      await publish(made.drop, made.entries);
      setMade({ ...made, saved: true });
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const link = made ? `${typeof window !== "undefined" ? window.location.origin : SITE.links.site}/claim/${made.drop}` : "";

  return (
    <Section id="airdrop" index="02" title="Airdrop · people claim their share">
      {made ? (
        <div className="space-y-4">
          <p className="text-[15px]">
            Your drop is live. <span className="text-gold">{made.entries.length.toLocaleString("en-US")} wallets</span> can claim for the next {days} days.
          </p>
          <div className="border border-line bg-panel-2 p-3.5">
            <span className="label">Claim link</span>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <code className="num break-all text-[13px] text-sea">{link}</code>
              <button onClick={() => void navigator.clipboard?.writeText(link)} className="chip text-muted">
                Copy
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`/claim/${made.drop}`} className="btn btn-gold">
              Open the claim page
            </a>
            <button onClick={() => download(made.drop, made.token, made.entries)} className="btn">
              Download claims file
            </button>
            {!made.saved && (
              <button onClick={() => void retry()} disabled={!!busy} className="btn btn-sea">
                {busy ?? "Save the list again"}
              </button>
            )}
            <a href={explorerTx(made.tx)} target="_blank" rel="noreferrer" className="btn">
              Transaction ↗
            </a>
            <button onClick={() => (setMade(null), setText(""), setMsg(null))} className="btn">
              New drop
            </button>
          </div>
          {msg && <p className="num text-[12.5px] text-amber">{msg}</p>}
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
          <div className="space-y-4">
            <AssetField value={tokenInput} onChange={(v) => (setTokenInput(v), setMsg(null))} asset={asset} />
            <ListField value={text} onChange={(v) => (setText(v), setMsg(null))} />
            {parsed && <Problems errors={parsed.errors} />}
            {tooBig && <p className="num text-[12px] text-amber">Lists can hold up to {SITE.maxDropList.toLocaleString("en-US")} wallets.</p>}
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <Stat label="Wallets" value={parsed ? parsed.entries.length.toLocaleString("en-US") : "—"} />
              <Stat label="Total locked" accent="gold" value={parsed ? amount(total, asset.decimals) : "—"} sub={asset.symbol || " "} />
            </div>
            <div>
              <span className="label">Claim period</span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {DAYS.map((d) => (
                  <button key={d} onClick={() => setDays(d)} className={`chip ${days === d ? "border-gold/60 text-gold" : "text-muted"}`}>
                    {d} days
                  </button>
                ))}
              </div>
            </div>
            <div className="num border border-line bg-panel-2 px-3.5 py-3 text-[12px] leading-relaxed text-muted">
              Fee: {fee != null ? `${amount(fee)} HYPE per drop` : IS_LIVE ? "…" : "set at launch"}
              <br />
              The full amount goes into the drop&apos;s own contract when you create it. Each listed wallet claims its own share (anyone can pay the gas for them; it always goes to the
              listed wallet). After {days} days you can take back whatever wasn&apos;t claimed.
            </div>
            {short && <p className="num text-[12px] text-amber">Your wallet holds less than this drop needs.</p>}
            <button onClick={() => void create()} disabled={!canCreate} className="btn btn-gold h-12 w-full">
              {busy ?? (IS_LIVE ? "Create airdrop" : "Opens at launch")}
            </button>
            {msg && <p className="num text-[12.5px] text-soft">{msg}</p>}
          </div>
        </div>
      )}
    </Section>
  );
}
