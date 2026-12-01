import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAddress, isAddress } from "viem";
import { ClaimView } from "@/components/claim";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SITE } from "@/config/site";

export const metadata: Metadata = { title: `Claim · ${SITE.brand.name}` };

export default async function ClaimPage({ params }: { params: Promise<{ drop: string }> }) {
  const { drop } = await params;
  if (!isAddress(drop)) notFound();
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1000px] px-4 py-8 pb-16 sm:px-6">
        <ClaimView drop={getAddress(drop)} />
      </main>
      <Footer />
    </div>
  );
}
