#!/usr/bin/env bash
# THROWAWAY trusted setup for the tests: random keys made on this machine, never for production.
# The production keys come from the ceremony (see ceremony/ and scripts/ceremony.sh).
# Writes build/<name>.zkey and build/<name>.vkey.json.
set -euo pipefail
cd "$(dirname "$0")/.."
SNARK="npx --no-install snarkjs"
POWER="${POWER:-15}"   # 2^15 = 32768 constraints, enough for both circuits
PTAU="build/pot${POWER}_dev.ptau"
ENTROPY="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"

if [ ! -f "$PTAU" ]; then
  $SNARK powersoftau new bn128 "$POWER" build/pot_0.ptau
  $SNARK powersoftau contribute build/pot_0.ptau build/pot_1.ptau --name="dev" -e="$ENTROPY"
  $SNARK powersoftau prepare phase2 build/pot_1.ptau "$PTAU"
  rm -f build/pot_0.ptau build/pot_1.ptau
fi

for c in ${CIRCUITS:-spend position}; do
  $SNARK groth16 setup "build/$c.r1cs" "$PTAU" "build/${c}_0.zkey"
  $SNARK zkey contribute "build/${c}_0.zkey" "build/$c.zkey" --name="dev" -e="$ENTROPY"
  rm -f "build/${c}_0.zkey"
  $SNARK zkey export verificationkey "build/$c.zkey" "build/$c.vkey.json"
done
echo "OK: throwaway zkey and vkey in build/"
