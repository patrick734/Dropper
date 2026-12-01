// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Script, console2} from "forge-std/Script.sol";
import {DropFeeVault} from "../src/DropFeeVault.sol";
import {DropMultisender} from "../src/DropMultisender.sol";
import {DropFactory} from "../src/DropFactory.sol";

/**
 * Deploys Dropper on Elysium mainnet: the fee vault, the multisender and the airdrop factory (which deploys the
 * MerkleDrop implementation its drops are cloned from). Fees default to 0.02 HYPE per multisend and 0.1 HYPE per drop.
 *
 *   forge script script/Deploy.s.sol --rpc-url elysium --broadcast --account <keystore>
 */
contract Deploy is Script {
    function run() external returns (DropFeeVault vault, DropMultisender sender, DropFactory factory) {
        if (block.chainid != 99901 && !vm.envOr("ALLOW_OTHER_CHAIN", false)) revert("Not Elysium mainnet (chain 99901)");
        vm.startBroadcast();
        address owner = vm.envOr("OWNER", msg.sender);
        address treasury = vm.envOr("TREASURY", owner);
        vault = new DropFeeVault(owner, treasury);
        sender = new DropMultisender(owner, payable(address(vault)), vm.envOr("MULTISEND_FEE", uint256(0.02 ether)));
        factory = new DropFactory(owner, payable(address(vault)), vm.envOr("DROP_FEE", uint256(0.1 ether)));
        vm.stopBroadcast();
        console2.log("DropFeeVault:   ", address(vault));
        console2.log("DropMultisender:", address(sender));
        console2.log("DropFactory:    ", address(factory));
        console2.log("MerkleDrop impl:", factory.implementation());
        console2.log("Owner:", owner, "Treasury:", treasury);
        console2.log("Deployed at block (approx):", block.number);
    }
}
