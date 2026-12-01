/** One airdrop as the feed shows it. Big numbers are decimal strings. */
export type DropInfo = {
  drop: string;
  creator: string;
  token: string;
  symbol: string;
  decimals: number;
  total: string;
  claimed: string;
  deadline: number;
  recipients: number;
  txHash: string;
  /** Whether this site holds the list (so people can claim here). */
  listed: boolean;
};

export type ClaimInfo = { index: number; account: string; amount: string; proof: string[]; claimed: boolean } | null;
