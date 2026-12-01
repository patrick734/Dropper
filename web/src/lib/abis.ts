import { parseAbi } from "viem";

export { dropFactoryAbi as factoryAbi, dropMultisenderAbi as multisenderAbi, merkleDropAbi as dropAbi } from "./contract-abis";

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);
