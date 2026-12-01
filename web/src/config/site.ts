/**
 * Every setting for the Dropper site lives here. Until the contract addresses are set, the site shows its pre-launch
 * state (lists can be checked and previewed; sending and creating drops open at launch).
 */

export const SITE = {
  brand: {
    name: "Dropper",
    ticker: "DROP",
    tagline: "Send HYPE or any token to hundreds of wallets in one transaction, or set up an airdrop people claim.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    multisender: "0xd83831a7d9Be57B4FAB7d41618B4aB3FfDcAb584" as `0x${string}` | "",
    factory: "0x07f3f8Ea6a69bf4fd3B41B7f733F2F55d42DD5B1" as `0x${string}` | "",
    feeVault: "0x0f3E943B17084FdDB666d11d9b91506a7Bec6F28" as `0x${string}` | "",
    /** Block the contracts were deployed at, so the recent-drops feed doesn't scan the whole chain. */
    deployBlock: 14703094,
    /** The $DROP token, once launched on Montra. */
    token: "0x4273fce3175694f7a78f9245893dcb8e159353fa" as `0x${string}` | "",
  },

  /** Recipients per multisend transaction (the contract allows up to 500). */
  batchSize: 300,
  /** Largest airdrop list the site stores for claiming. */
  maxDropList: 5000,

  links: {
    /** The site's own address: share cards and links on X point here. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://dropper.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once the multisender and factory are set. */
export const IS_LIVE = Boolean(SITE.addresses.multisender && SITE.addresses.factory);
