import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { claimFor } from "@/lib/drops.server";

export const dynamic = "force-dynamic";

/** ?account=0x… → that wallet's entry and proof in this drop (null if it isn't on the list). */
export async function GET(req: Request, ctx: { params: Promise<{ drop: string }> }) {
  const { drop } = await ctx.params;
  const account = new URL(req.url).searchParams.get("account");
  if (!isAddress(drop) || !account || !isAddress(account)) return NextResponse.json({ error: "Bad address." }, { status: 400 });
  try {
    return NextResponse.json(await claimFor(drop, account));
  } catch (e) {
    console.error("claim", e);
    return NextResponse.json({ error: "Couldn't read Elysium right now." }, { status: 502 });
  }
}
