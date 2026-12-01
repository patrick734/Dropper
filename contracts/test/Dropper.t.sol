// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {DropFeeVault} from "../src/DropFeeVault.sol";
import {DropMultisender} from "../src/DropMultisender.sol";
import {DropFactory} from "../src/DropFactory.sol";
import {MerkleDrop} from "../src/MerkleDrop.sol";

contract Coin is ERC20 {
    constructor() ERC20("Coin", "COIN") {
        _mint(msg.sender, 1e30);
    }
}

contract Refuser {
    receive() external payable {
        revert("no");
    }
}

contract DropperTest is Test {
    DropFeeVault vault;
    DropMultisender sender;
    DropFactory factory;
    Coin coin;
    address owner = makeAddr("owner");
    address treasury = makeAddr("treasury");
    address alice = makeAddr("alice");
    address[4] who;
    uint256[4] amt = [uint256(100 ether), 250 ether, 50 ether, 600 ether];

    function setUp() public {
        vault = new DropFeeVault(owner, treasury);
        sender = new DropMultisender(owner, payable(address(vault)), 0.02 ether);
        factory = new DropFactory(owner, payable(address(vault)), 0.1 ether);
        coin = new Coin();
        coin.transfer(alice, 1e24);
        vm.deal(alice, 10_000 ether);
        who = [makeAddr("w0"), makeAddr("w1"), makeAddr("w2"), makeAddr("w3")];
    }

    // ---------------------------------------------------------------- merkle helpers (sorted-pair tree, like OZ)

    function _leaf(uint256 i) internal view returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(i, who[i], amt[i]))));
    }

    function _pair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b ? keccak256(abi.encode(a, b)) : keccak256(abi.encode(b, a));
    }

    function _root() internal view returns (bytes32) {
        return _pair(_pair(_leaf(0), _leaf(1)), _pair(_leaf(2), _leaf(3)));
    }

    function _proof(uint256 i) internal view returns (bytes32[] memory p) {
        p = new bytes32[](2);
        p[0] = _leaf(i ^ 1);
        p[1] = i < 2 ? _pair(_leaf(2), _leaf(3)) : _pair(_leaf(0), _leaf(1));
    }

    function _lists(uint256 n) internal view returns (address[] memory to, uint256[] memory a, uint256 total) {
        to = new address[](n);
        a = new uint256[](n);
        for (uint256 i; i < n; ++i) {
            to[i] = address(uint160(0x1000 + i));
            a[i] = (i + 1) * 1 ether;
            total += a[i];
        }
    }

    // ---------------------------------------------------------------- multisender

    function test_sendHype_paysEveryone_andTheFee() public {
        (address[] memory to, uint256[] memory a, uint256 total) = _lists(50);
        vm.prank(alice);
        sender.sendHype{value: total + 0.02 ether}(to, a);
        assertEq(to[49].balance, 50 ether);
        assertEq(address(vault).balance, 0.02 ether);
        assertEq(address(sender).balance, 0);
    }

    function test_sendHype_exactValueOnly() public {
        (address[] memory to, uint256[] memory a, uint256 total) = _lists(3);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DropMultisender.WrongValue.selector, total + 0.02 ether));
        sender.sendHype{value: total}(to, a);
    }

    function test_sendToken_straightFromTheSender() public {
        (address[] memory to, uint256[] memory a, uint256 total) = _lists(200);
        vm.startPrank(alice);
        coin.approve(address(sender), total);
        sender.sendToken{value: 0.02 ether}(IERC20(address(coin)), to, a);
        vm.stopPrank();
        assertEq(coin.balanceOf(to[199]), 200 ether);
        assertEq(coin.balanceOf(address(sender)), 0);
    }

    function test_multisender_limits() public {
        (address[] memory to, uint256[] memory a,) = _lists(501);
        vm.prank(alice);
        vm.expectRevert(DropMultisender.TooMany.selector);
        sender.sendToken{value: 0.02 ether}(IERC20(address(coin)), to, a);
        uint256[] memory short = new uint256[](2);
        vm.prank(alice);
        vm.expectRevert(DropMultisender.LengthMismatch.selector);
        sender.sendToken{value: 0.02 ether}(IERC20(address(coin)), to, short);
        // A recipient that refuses HYPE fails the whole batch (nothing half-sent).
        address[] memory bad = new address[](2);
        bad[0] = makeAddr("ok");
        bad[1] = address(new Refuser());
        uint256[] memory ba = new uint256[](2);
        ba[0] = 1 ether;
        ba[1] = 1 ether;
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(DropMultisender.TransferFailed.selector, bad[1]));
        sender.sendHype{value: 2.02 ether}(bad, ba);
        assertEq(bad[0].balance, 0);
    }

    // ---------------------------------------------------------------- airdrops

    function _tokenDrop() internal returns (MerkleDrop d) {
        vm.startPrank(alice);
        coin.approve(address(factory), 1_000 ether);
        d = MerkleDrop(payable(factory.createDrop{value: 0.1 ether}(address(coin), _root(), 1_000 ether, 30 days, 4)));
        vm.stopPrank();
    }

    function test_tokenDrop_isFunded_andEveryoneClaimsTheirShare() public {
        MerkleDrop d = _tokenDrop();
        assertEq(coin.balanceOf(address(d)), 1_000 ether);
        assertEq(address(vault).balance, 0.1 ether);
        for (uint256 i; i < 4; ++i) {
            // Anyone can submit; the tokens go to the listed wallet.
            d.claim(i, who[i], amt[i], _proof(i));
            assertEq(coin.balanceOf(who[i]), amt[i]);
        }
        assertEq(coin.balanceOf(address(d)), 0);
        assertEq(d.claimed(), 1_000 ether);
    }

    function test_claim_rejectsWrongProofs_andDoubleClaims() public {
        MerkleDrop d = _tokenDrop();
        vm.expectRevert(MerkleDrop.InvalidProof.selector);
        d.claim(0, who[0], amt[0] + 1, _proof(0)); // wrong amount
        vm.expectRevert(MerkleDrop.InvalidProof.selector);
        d.claim(0, alice, amt[0], _proof(0)); // wrong wallet
        d.claim(1, who[1], amt[1], _proof(1));
        vm.expectRevert(MerkleDrop.AlreadyClaimed.selector);
        d.claim(1, who[1], amt[1], _proof(1));
    }

    function test_hypeDrop() public {
        vm.prank(alice);
        MerkleDrop d = MerkleDrop(payable(factory.createDrop{value: 1_000.1 ether}(address(0), _root(), 1_000 ether, 30 days, 4)));
        assertEq(address(d).balance, 1_000 ether);
        d.claim(3, who[3], amt[3], _proof(3));
        assertEq(who[3].balance, 600 ether);
    }

    function test_afterTheDeadline_onlyTheCreatorTakesTheRest() public {
        MerkleDrop d = _tokenDrop();
        d.claim(0, who[0], amt[0], _proof(0));
        vm.prank(alice);
        vm.expectRevert(MerkleDrop.NotYet.selector);
        d.sweep();
        vm.warp(block.timestamp + 30 days + 1);
        vm.expectRevert(MerkleDrop.Expired.selector);
        d.claim(1, who[1], amt[1], _proof(1));
        vm.expectRevert(MerkleDrop.NotCreator.selector);
        d.sweep();
        uint256 before = coin.balanceOf(alice);
        vm.prank(alice);
        d.sweep();
        assertEq(coin.balanceOf(alice) - before, 900 ether);
    }

    function test_cloneCantBeReinitialized_andImplementationIsLocked() public {
        MerkleDrop d = _tokenDrop();
        vm.expectRevert(MerkleDrop.AlreadyInitialized.selector);
        d.initialize(alice, address(coin), bytes32(uint256(1)), 1, 1);
        MerkleDrop impl = MerkleDrop(payable(factory.implementation()));
        vm.expectRevert(MerkleDrop.AlreadyInitialized.selector);
        impl.initialize(alice, address(coin), bytes32(uint256(1)), 1, 1);
    }

    function test_factory_checks() public {
        vm.startPrank(alice);
        vm.expectRevert(DropFactory.BadDrop.selector);
        factory.createDrop{value: 0.1 ether}(address(coin), bytes32(0), 1 ether, 30 days, 1);
        vm.expectRevert(DropFactory.BadDrop.selector);
        factory.createDrop{value: 0.1 ether}(address(coin), _root(), 1 ether, 1 hours, 1);
        vm.expectRevert(abi.encodeWithSelector(DropFactory.WrongValue.selector, 0.1 ether));
        factory.createDrop{value: 0}(address(coin), _root(), 1 ether, 30 days, 1);
        vm.stopPrank();
        assertEq(factory.dropCount(), 0);
    }

    // ---------------------------------------------------------------- fees & owner

    function test_fees_toTheTreasury_andCaps() public {
        _tokenDrop();
        vault.withdraw();
        assertEq(treasury.balance, 0.1 ether);
        vm.startPrank(owner);
        vm.expectRevert(DropMultisender.InvalidConfig.selector);
        sender.setFee(1.1 ether);
        vm.expectRevert(DropFactory.InvalidConfig.selector);
        factory.setFee(5.1 ether);
        sender.setFee(0);
        vm.stopPrank();
        vm.expectRevert();
        factory.setFee(0);
    }

    function testFuzz_sendHype(uint8 n, uint64 each) public {
        uint256 count = bound(uint256(n), 1, 100);
        uint256 a = bound(uint256(each), 1, 10 ether);
        address[] memory to = new address[](count);
        uint256[] memory amts = new uint256[](count);
        for (uint256 i; i < count; ++i) {
            to[i] = address(uint160(0x5000 + i));
            amts[i] = a;
        }
        vm.prank(alice);
        sender.sendHype{value: a * count + 0.02 ether}(to, amts);
        assertEq(to[count - 1].balance, a);
    }
}
