#!/usr/bin/env bash
# Verifies Dropper's contracts on the Elysium explorer (Blockscout).
#
#   OWNER=0x… ./script/verify.sh <vault> <multisender> <factory> <merkle drop implementation>
# TREASURY, MULTISEND_FEE and DROP_FEE default to what the deploy script used (OWNER, 0.02 HYPE, 0.1 HYPE).
set -euo pipefail
cd "$(dirname "$0")/.."
VAULT=${1:?Usage: OWNER=0x… ./script/verify.sh <vault> <multisender> <factory> <implementation>}
SENDER=${2:?}; FACTORY=${3:?}; IMPL=${4:?}
OWNER=${OWNER:?Set OWNER to the owner (the deployer by default)}
TREASURY=${TREASURY:-$OWNER}
V=(--chain 99901 --verifier blockscout --verifier-url https://elysium.kinetiq.xyz/api/ --watch)
forge verify-contract "$VAULT" src/DropFeeVault.sol:DropFeeVault "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address)' "$OWNER" "$TREASURY")"
forge verify-contract "$SENDER" src/DropMultisender.sol:DropMultisender "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address,uint256)' "$OWNER" "$VAULT" "${MULTISEND_FEE:-20000000000000000}")"
forge verify-contract "$FACTORY" src/DropFactory.sol:DropFactory "${V[@]}" --constructor-args "$(cast abi-encode 'constructor(address,address,uint256)' "$OWNER" "$VAULT" "${DROP_FEE:-100000000000000000}")"
forge verify-contract "$IMPL" src/MerkleDrop.sol:MerkleDrop "${V[@]}"
