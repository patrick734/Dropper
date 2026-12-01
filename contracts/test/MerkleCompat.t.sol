// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// Checks proofs from the site's tree builder (web/scripts/check-merkle.ts prints them; pass them in the env) against
/// the same check MerkleDrop makes. Skipped when MK_ROOT isn't set.
contract MerkleCompatTest is Test {
    function test_siteProofsVerify() public {
        bytes32 root = vm.envOr("MK_ROOT", bytes32(0));
        if (root == bytes32(0)) return;
        string[5] memory names = ["w0", "w1", "w2", "w3", "w4"];
        uint256[5] memory amounts = [uint256(100 ether), 250 ether, 50 ether, 600 ether, 7 ether];
        for (uint256 i; i < 5; ++i) {
            bytes32[] memory p = vm.envBytes32(string.concat("MK_PROOF_", vm.toString(i)), ",");
            bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(i, makeAddr(names[i]), amounts[i]))));
            assertTrue(MerkleProof.verify(p, root, leaf), names[i]);
        }
    }
}
