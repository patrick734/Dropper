"use client";

import { useMemo, useState } from "react";
import type { Address } from "viem";
import { usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { chunk, useAsset } from "@/lib/asset";
import { erc20Abi, multisenderAbi } from "@/lib/abis";
import { explorerTx } from "@/lib/chain";
import { amount } from "@/lib/format";
import { explain, useReadyWallet } from "@/lib/hooks";
import { parseList } from "@/lib/merkle";
import { AssetField, ListField, Problems } from "./asset-field";
import { Section, Stat } from "./ui";

/** Pay a list of wallets directly, in as few transactions as the list needs. */
export function Multisend() {
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { address, ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const [tokenInput, setTokenInput] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  /** Transactions sent for the current list, so a stopped run carries on where it left off. */
  const [done, setDone] = useState<string[]>([]);

  const asset = useAsset(tokenInput);
  const parsed = useMemo(() => (text.trim() && asset.ready ? parseList(text, asset.decimals) : null), [text, asset.ready, asset.decimals]);
  const batches = useMemo(() => chunk(parsed?.entries ?? [], SITE.batchSize), [parsed]);
  const ms = { address: SITE.addresses.multisender as Address, abi: multisenderAbi, chainId: ELYSIUM.id } as const;
  const fee = useReadContract({ ...ms, functionName: "fee", query: { enabled: IS_LIVE } }).data as bigint | undefined;

  const total = parsed?.total ?? 0n;
  const feeTotal = (fee ?? 0n) * BigInt(batches.length);
  const short = asset.balance != null && (asset.isHype ? asset.balance < total + feeTotal : asset.balance < total);
  const canSend = IS_LIVE && !!parsed && parsed.entries.length > 0 && parsed.errors.length === 0 && fee != null && !busy;

  const reset = (fn: () => void) => {
    fn();
    setDone([]);
    setMsg(null);
  };

  const send = async () => {
    if (!parsed || fee == null) return;
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      if (!asset.isHype) {
        const left = batches.slice(done.length).reduce((s, b) => s + b.reduce((x, e) => x + e.amount, 0n), 0n);
        const allowed = await pc!.readContract({ address: asset.token, abi: erc20Abi, functionName: "allowance", args: [address!, ms.address] });
        if (allowed < left) {
          setBusy(`Approve ${asset.symbol} in your wallet…`);
          const h = await writeContractAsync({ address: asset.token, abi: erc20Abi, functionName: "approve", args: [ms.address, left], chainId: ELYSIUM.id });
          setBusy("Approving…");
          await pc!.waitForTransactionReceipt({ hash: h });
        }
      }
      const sent = [...done];
      for (let i = sent.length; i < batches.length; i++) {
        const b = batches[i];
        const to = b.map((e) => e.account);
        const amounts = b.map((e) => e.amount);
        const sum = amounts.reduce((s, a) => s + a, 0n);
        setBusy(`Transaction ${i + 1} of ${batches.length}: confirm in wallet…`);
        const hash = asset.isHype
          ? await writeContractAsync({ ...ms, functionName: "sendHype", args: [to, amounts], value: sum + fee })
          : await writeContractAsync({ ...ms, functionName: "sendToken", args: [asset.token, to, amounts], value: fee });
        setBusy(`Transaction ${i + 1} of ${batches.length}: sending…`);
        const r = await pc!.waitForTransactionReceipt({ hash });
        if (r.status !== "success") throw new Error(`Transaction ${i + 1} failed. Nothing in it was sent.`);
        sent.push(hash);
        setDone([...sent]);
      }
      setMsg(`Sent ${amount(total, asset.decimals)} ${asset.symbol} to ${parsed.entries.length} wallets.`);
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(null);
    }
  };

  const finished = done.length > 0 && done.length === batches.length;
  return (
    <Section id="send" index="01" title="Multisend · pay a list now">
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <AssetField value={tokenInput} onChange={(v) => reset(() => setTokenInput(v))} asset={asset} />
          <ListField value={text} onChange={(v) => reset(() => setText(v))} />
          {parsed && <Problems errors={parsed.errors} />}
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Wallets" value={parsed ? parsed.entries.length.toLocaleString("en-US") : "—"} sub={batches.length > 1 ? `${batches.length} transactions` : batches.length ? "1 transaction" : " "} />
            <Stat label="Total" accent="gold" value={parsed ? amount(total, asset.decimals) : "—"} sub={asset.symbol || " "} />
          </div>
          <div className="num border border-line bg-panel-2 px-3.5 py-3 text-[12px] leading-relaxed text-muted">
            Fee: {fee != null ? `${amount(fee)} HYPE per transaction` : IS_LIVE ? "…" : "set at launch"}
            {batches.length > 0 && fee != null && <> · {amount(feeTotal)} HYPE in all</>}
            <br />
            {asset.isHype ? "HYPE goes from your wallet through the contract to each address in the same transaction." : "Tokens go straight from your wallet to each address. You approve the exact total first."}
            <br />
            Up to {SITE.batchSize} wallets per transaction. If any payment in a transaction fails, none of it goes through.
          </div>
          {short && <p className="num text-[12px] text-amber">Your wallet holds less than this list needs.</p>}
          <button onClick={() => void send()} disabled={!canSend || finished} className="btn btn-gold h-12 w-full">
            {busy ?? (!IS_LIVE ? "Opens at launch" : finished ? "Sent" : done.length ? `Continue from transaction ${done.length + 1}` : "Send")}
          </button>
          {msg && <p className="num text-[12.5px] text-soft">{msg}</p>}
          {done.length > 0 && (
            <ul className="num space-y-0.5 text-[11.5px]">
              {done.map((h, i) => (
                <li key={h}>
                  <a href={explorerTx(h)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
                    Transaction {i + 1} ↗
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Section>
  );
}
