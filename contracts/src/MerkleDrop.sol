// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {BitMaps} from "@openzeppelin/contracts/utils/structs/BitMaps.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title MerkleDrop
 * @notice One claim-based airdrop (deployed as a clone by DropFactory). It holds the tokens (or HYPE) for a list fixed
 *         by its Merkle root; each listed wallet claims its own amount with a proof. Anyone can submit a claim on a
 *         wallet's behalf, and the tokens always go to the listed wallet. After the deadline the creator can take back
 *         whatever wasn't claimed. Nobody else can move the funds.
 *
 *         Leaves are keccak256(bytes.concat(keccak256(abi.encode(index, account, amount)))).
 */
contract MerkleDrop is ReentrancyGuard {
    using SafeERC20 for IERC20;
    using BitMaps for BitMaps.BitMap;

    address public factory;
    address public creator;
    /// @notice The token being dropped; address(0) means native HYPE.
    address public token;
    bytes32 public merkleRoot;
    uint256 public total;
    uint256 public claimed;
    uint64 public deadline;
    BitMaps.BitMap private _claimed;

    event Claimed(uint256 indexed index, address indexed account, uint256 amount);
    event Swept(address indexed to, uint256 amount);

    error AlreadyInitialized();
    error AlreadyClaimed();
    error InvalidProof();
    error Expired();
    error NotYet();
    error NotCreator();
    error TransferFailed();

    /// @dev The implementation can never be initialized.
    constructor() {
        factory = address(1);
    }

    function initialize(address creator_, address token_, bytes32 root, uint256 total_, uint64 deadline_) external {
        if (factory != address(0)) revert AlreadyInitialized();
        factory = msg.sender;
        creator = creator_;
        token = token_;
        merkleRoot = root;
        total = total_;
        deadline = deadline_;
    }

    receive() external payable {
        if (msg.sender != factory) revert TransferFailed();
    }

    function isClaimed(uint256 index) external view returns (bool) {
        return _claimed.get(index);
    }

    function claim(uint256 index, address account, uint256 amount, bytes32[] calldata proof) external nonReentrant {
        if (block.timestamp > deadline) revert Expired();
        if (_claimed.get(index)) revert AlreadyClaimed();
        bytes32 leaf = keccak256(bytes.concat(keccak256(abi.encode(index, account, amount))));
        if (!MerkleProof.verifyCalldata(proof, merkleRoot, leaf)) revert InvalidProof();
        _claimed.set(index);
        claimed += amount;
        _pay(account, amount);
        emit Claimed(index, account, amount);
    }

    /// @notice After the deadline, the creator takes back what's left.
    function sweep() external nonReentrant {
        if (msg.sender != creator) revert NotCreator();
        if (block.timestamp <= deadline) revert NotYet();
        uint256 left = token == address(0) ? address(this).balance : IERC20(token).balanceOf(address(this));
        _pay(creator, left);
        emit Swept(creator, left);
    }

    function _pay(address to, uint256 amount) private {
        if (amount == 0) return;
        if (token == address(0)) {
            (bool ok,) = to.call{value: amount}("");
            if (!ok) revert TransferFailed();
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
    }
}
