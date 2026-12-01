import { Airdrop } from "@/components/airdrop";
import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Multisend } from "@/components/multisend";
import { Recent } from "@/components/recent";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Token distribution on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Pay hundreds of wallets in one go. <span className="text-gold">Or let them claim.</span>
          </h1>
          <p className="mt-4 max-w-[680px] text-[15px] leading-relaxed text-soft">
            Paste a list of addresses and amounts. Send HYPE or any token to all of them now, or lock it in an airdrop each wallet claims from a link you share.
          </p>
        </div>
        <Multisend />
        <Airdrop />
        <Recent />
        <Contracts />
      </main>
      <Footer />
    </div>
  );
}
