#!/usr/bin/env bash
# Groth16 phase 2 ceremony on top of the Perpetual Powers of Tau (PSE, 80 contributors).
#
#   ceremony.sh init                      # groth16 setup + first contribution (random, discarded)
#   ceremony.sh contribute <name>         # add one contribution (run on another contributor's machine)
#   ceremony.sh finalize <beaconHex>      # beacon publik -> verifikasi -> export vkey + verifier Solidity
#
# Security: a fake proof is only possible if ALL phase 2 contributors (and all ptau contributors)
# collude / keep their entropy. One honest contributor who discards their entropy is enough.
# Extra contributors: copy build/ceremony/<c>_NNNN.zkey to another machine, run `contribute`, copy it back.
set -euo pipefail
cd "$(dirname "$0")/.."
SNARK="npx --no-install snarkjs"
PTAU="${PTAU:-build/ppot_0080_15.ptau}"
PTAU_SHA256="${PTAU_SHA256:-4a8eb5a754ed4710d6ad603c2e1a89c72325a448e4474f8694d2c71c7c272f3d}"
OUT="${OUT:-build/verifiers}"   # the generated Solidity verifiers (they are in Qubrix-apps/contracts)
DIR=build/ceremony
CIRCUITS="${CIRCUITS:-spend position}"
mkdir -p "$DIR" "$OUT"

check_ptau() {
  [ -f "$PTAU" ] || { echo "ptau missing: $PTAU"; exit 1; }
  got="$(sha256sum "$PTAU" | cut -d' ' -f1)"
  [ "$got" = "$PTAU_SHA256" ] || { echo "wrong ptau sha256: $got"; exit 1; }
}
latest() { ls "$DIR/$1"_[0-9][0-9][0-9][0-9].zkey 2>/dev/null | sort | tail -1; }
next_idx() { l="$(latest "$1")"; n="${l##*_}"; n="${n%.zkey}"; printf "%04d" $((10#$n + 1)); }
# entropy = urandom, mixed with EXTRA_ENTROPY (text from the contributor) when present
entropy() {
  local r; r="$(head -c 64 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  if [ -n "${EXTRA_ENTROPY:-}" ]; then r="$(printf '%s%s' "$r" "$EXTRA_ENTROPY" | sha256sum | cut -d' ' -f1)"; fi
  echo "$r"
}

cmd="${1:-}"
case "$cmd" in
  init)
    check_ptau
    for c in $CIRCUITS; do
      $SNARK groth16 setup "build/$c.r1cs" "$PTAU" "$DIR/${c}_0000.zkey"
    done
    "$0" contribute "contributor-1"
    ;;
  contribute)
    name="${2:?contributor name}"
    # interactive terminal: ask for random text (hidden, never in logs / shell history)
    if [ -t 0 ] && [ -z "${EXTRA_ENTROPY:-}" ]; then
      read -rsp "Type a long random text (not shown), then Enter: " EXTRA_ENTROPY; echo
      export EXTRA_ENTROPY
    fi
    for c in $CIRCUITS; do
      in="$(latest "$c")"; idx="$(next_idx "$c")"
      $SNARK zkey contribute "$in" "$DIR/${c}_${idx}.zkey" --name="$name" -e="$(entropy)" | tee -a "$DIR/transcript.log"
    done
    echo "OK kontribusi '$name'"
    ;;
  finalize)
    beacon="${2:?beacon hex (for example a Bitcoin block hash or drand randomness)}"
    check_ptau
    : > "$DIR/transcript.log.tmp"
    for c in $CIRCUITS; do
      in="$(latest "$c")"
      $SNARK zkey beacon "$in" "build/$c.zkey" "$beacon" 10 -n="beacon" | tee -a "$DIR/transcript.log.tmp"
      $SNARK zkey verify "build/$c.r1cs" "$PTAU" "build/$c.zkey" 2>&1 | tee -a "$DIR/transcript.log.tmp" | grep -q "ZKey Ok" \
        || { echo "zkey verification FAILED: $c"; exit 1; }
      $SNARK zkey export verificationkey "build/$c.zkey" "build/$c.vkey.json"
      Name="$(tr '[:lower:]' '[:upper:]' <<< "${c:0:1}")${c:1}"
      $SNARK zkey export solidityverifier "build/$c.zkey" "$OUT/${Name}Verifier.sol"
      sed -i "s/contract Groth16Verifier/contract ${Name}Verifier/" "$OUT/${Name}Verifier.sol"
      echo "$c.zkey sha256 $(sha256sum "build/$c.zkey" | cut -d' ' -f1)" >> "$DIR/transcript.log.tmp"
    done
    {
      echo "ptau: $PTAU sha256 $PTAU_SHA256"
      echo "beacon: $beacon (10 iterations)"
      cat "$DIR/transcript.log.tmp" "$DIR/transcript.log" 2>/dev/null
    } > "$DIR/TRANSCRIPT.txt"
    rm -f "$DIR/transcript.log.tmp"
    echo "OK: zkey + vkey in build/, verifiers in $OUT, transcript in $DIR/TRANSCRIPT.txt"
    ;;
  *) sed -n 2,12p "$0"; exit 1 ;;
esac
