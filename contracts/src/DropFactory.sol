// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MerkleDrop} from "./MerkleDrop.sol";

/**
 * @title DropFactory
 * @notice Creates claim-based airdrops: each one is a MerkleDrop clone funded with the full amount at creation, so the
 *         list it was built from is always fully backed. A flat fee per drop, in HYPE, goes to the fee vault. The owner
 *         can change the fee (at most `MAX_FEE`) and nothing else; it has no access to any drop's funds.
 */
contract DropFactory is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_FEE = 5 ether;
    uint256 public constant MIN_DURATION = 1 days;
    uint256 public constant MAX_DURATION = 730 days;

    address public immutable implementation;
    address payable public immutable feeVault;
    uint256 public fee;
    address[] public drops;

    event DropCreated(address indexed drop, address indexed creator, address indexed token, bytes32 merkleRoot, uint256 total, uint256 deadline, uint256 recipients);
    event FeeSet(uint256 fee);

    error InvalidConfig();
    error BadDrop();
    error WrongValue(uint256 expected);
    error ShortTransfer();
    error TransferFailed();

    constructor(address owner_, address payable feeVault_, uint256 fee_) Ownable(owner_) {
        if (feeVault_ == address(0) || fee_ > MAX_FEE) revert InvalidConfig();
        implementation = address(new MerkleDrop());
        feeVault = feeVault_;
        fee = fee_;
        emit FeeSet(fee_);
    }

    /**
     * @notice Creates and funds a drop. For HYPE (`token` = address(0)) send `total` plus the fee; for a token, approve
     *         `total` first and send only the fee. `recipients` is informational (shown by apps).
     */
    function createDrop(address token, bytes32 root, uint256 total, uint256 duration, uint256 recipients) external payable nonReentrant returns (address drop) {
        if (root == bytes32(0) || total == 0 || duration < MIN_DURATION || duration > MAX_DURATION) revert BadDrop();
        uint256 expected = token == address(0) ? total + fee : fee;
        if (msg.value != expected) revert WrongValue(expected);

        drop = Clones.clone(implementation);
        uint64 deadline = uint64(block.timestamp + duration);
        MerkleDrop(payable(drop)).initialize(msg.sender, token, root, total, deadline);
        if (token == address(0)) {
            (bool ok,) = drop.call{value: total}("");
            if (!ok) revert TransferFailed();
        } else {
            uint256 before = IERC20(token).balanceOf(drop);
            IERC20(token).safeTransferFrom(msg.sender, drop, total);
            if (IERC20(token).balanceOf(drop) - before != total) revert ShortTransfer();
        }
        if (fee != 0) {
            (bool ok,) = feeVault.call{value: fee}("");
            if (!ok) revert TransferFailed();
        }
        drops.push(drop);
        emit DropCreated(drop, msg.sender, token, root, total, deadline, recipients);
    }

    function dropCount() external view returns (uint256) {
        return drops.length;
    }

    function setFee(uint256 f) external onlyOwner {
        if (f > MAX_FEE) revert InvalidConfig();
        fee = f;
        emit FeeSet(f);
    }
}
