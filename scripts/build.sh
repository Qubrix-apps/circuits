#!/usr/bin/env bash
# Compile circuit -> build/<nama>.r1cs, build/<nama>_js/<nama>.wasm
set -euo pipefail
cd "$(dirname "$0")/.."
CIRCOM="${CIRCOM:-circom}"
command -v "$CIRCOM" >/dev/null || { echo "circom not found. Install: https://docs.circom.io/getting-started/installation/ (or set CIRCOM=...)"; exit 1; }
mkdir -p build
for c in ${CIRCUITS:-spend position}; do
  "$CIRCOM" "src/$c.circom" --r1cs --wasm --sym -l node_modules -o build
  npx snarkjs r1cs info "build/$c.r1cs" | grep -E "Constraints|Public|Private" || true
done
