import { NextResponse } from "next/server";
import { isAddress } from "viem";
import { recentDrops, saveList } from "@/lib/drops.server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The latest drops. */
export async function GET() {
  try {
    return NextResponse.json(await recentDrops(), { headers: { "cache-control": "public, max-age=15" } });
  } catch (e) {
    console.error("drops", e);
    return NextResponse.json({ error: "Couldn't read Elysium right now." }, { status: 502 });
  }
}

/** Stores a drop's list (checked against the drop's on-chain root) so its recipients can claim here. */
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { drop?: string; entries?: { account: string; amount: string }[] };
    if (!b.drop || !isAddress(b.drop) || !Array.isArray(b.entries)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
    await saveList(b.drop, b.entries);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't save the list." }, { status: 400 });
  }
}
