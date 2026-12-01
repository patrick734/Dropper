// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Ownable, Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title DropMultisender
 * @notice Sends HYPE or any token to many wallets in one transaction. Tokens go straight from the sender's wallet to
 *         each recipient (approve this contract first); it never holds them. A flat fee per transaction, in HYPE, goes
 *         to the fee vault. The owner can change the fee (at most `MAX_FEE`) and nothing else.
 */
contract DropMultisender is Ownable2Step, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint256 public constant MAX_FEE = 1 ether;
    uint256 public constant MAX_RECIPIENTS = 500;

    address payable public immutable feeVault;
    uint256 public fee;

    event Sent(address indexed sender, address indexed token, uint256 recipients, uint256 total);
    event FeeSet(uint256 fee);

    error InvalidConfig();
    error LengthMismatch();
    error TooMany();
    error WrongValue(uint256 expected);
    error TransferFailed(address to);

    constructor(address owner_, address payable feeVault_, uint256 fee_) Ownable(owner_) {
        if (feeVault_ == address(0) || fee_ > MAX_FEE) revert InvalidConfig();
        feeVault = feeVault_;
        fee = fee_;
        emit FeeSet(fee_);
    }

    /// @notice Sends HYPE: `msg.value` must equal the sum of `amounts` plus the fee.
    function sendHype(address[] calldata to, uint256[] calldata amounts) external payable nonReentrant {
        uint256 total = _check(to, amounts);
        if (msg.value != total + fee) revert WrongValue(total + fee);
        _payFee();
        for (uint256 i; i < to.length; ++i) {
            (bool ok,) = to[i].call{value: amounts[i], gas: 50_000}("");
            if (!ok) revert TransferFailed(to[i]);
        }
        emit Sent(msg.sender, address(0), to.length, total);
    }

    /// @notice Sends `token` from the caller to each recipient. Send the fee as `msg.value`.
    function sendToken(IERC20 token, address[] calldata to, uint256[] calldata amounts) external payable nonReentrant {
        uint256 total = _check(to, amounts);
        if (msg.value != fee) revert WrongValue(fee);
        _payFee();
        for (uint256 i; i < to.length; ++i) {
            token.safeTransferFrom(msg.sender, to[i], amounts[i]);
        }
        emit Sent(msg.sender, address(token), to.length, total);
    }

    function setFee(uint256 f) external onlyOwner {
        if (f > MAX_FEE) revert InvalidConfig();
        fee = f;
        emit FeeSet(f);
    }

    function _check(address[] calldata to, uint256[] calldata amounts) private pure returns (uint256 total) {
        if (to.length != amounts.length || to.length == 0) revert LengthMismatch();
        if (to.length > MAX_RECIPIENTS) revert TooMany();
        for (uint256 i; i < amounts.length; ++i) {
            total += amounts[i];
        }
    }

    function _payFee() private {
        if (fee == 0) return;
        (bool ok,) = feeVault.call{value: fee}("");
        if (!ok) revert TransferFailed(feeVault);
    }
}
