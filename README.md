# Qubrix circuits

The zero-knowledge circuits of [Qubrix](https://qubrix-apps.vercel.app), written in [Circom](https://docs.circom.io) and
proved with Groth16 on the BN254 curve (`bn128`), and the keys of the ceremony that made them.

A proof is made in the browser. The verifier contracts on Robinhood Chain check it, so nobody has to learn which note was
spent. The contracts are in [Qubrix-apps/contracts](https://github.com/Qubrix-apps/contracts).

## Circuits

| Circuit | Public inputs | Private inputs | Constraints | What it proves |
| :--- | ---: | ---: | ---: | :--- |
| `spend` | 8 | 53 | 27,917 | The caller owns up to two notes of one token in the tree, the nullifiers are right, the outputs are well formed and `inputs + publicAmount = outputs` |
| `position` | 5 | 4 | 3,001 | The caller owns a position commitment and sets who owns it next, and who owns the notes that the position pays out |

Public inputs of `spend`: `root`, `publicAmount`, `publicToken`, `actionHash`, two `nullifier`s and two `outCommitment`s.
Public inputs of `position`: `tokenId`, `positionCommitment`, `newPositionCommitment`, `outOwnerHash`, `actionHash`.
Both bind the `actionHash` that the contract recomputes from the calldata, so a proof cannot be reused for another
recipient, fee or range.

| Hash | Formula |
| :--- | :--- |
| Owner key | `ownerPk = Poseidon(spendingKey)` |
| Owner hash | `ownerHash = Poseidon(ownerPk, blinding)` |
| Note | `commitment = Poseidon(token, amount, ownerHash)` |
| Nullifier | `Poseidon(commitment, spendingKey, leafIndex)` |
| Position note | `positionCommitment = Poseidon(tokenId, ownerHash)` |

The Merkle tree has 20 levels, an empty leaf is `0` and an input of amount `0` skips the tree check (it stands in for a
missing note). Amounts are limited to 248 bits.

## Files

| Path | Contents |
| :--- | :--- |
| `src/` | `spend.circom`, `position.circom` and `lib/` (the note and Merkle templates) |
| `js/index.js` | The same hashes and the same Merkle tree in JavaScript, used to build inputs |
| `js/prover.js` | Builds a proof with `snarkjs` and formats it for the verifier contract. Runs in Node and in the browser |
| `ceremony/` | The verification keys, the transcript, the beacon and the SHA-256 of the proving files |
| `scripts/` | `build.sh` compiles, `ceremony.sh` runs a ceremony, `setup.sh` makes throwaway keys for tests, `check-onchain.mjs` compares the keys with the chain |
| `test/` | Circuit tests with valid and invalid witnesses, and tests of the ceremony files |

## The ceremony

The keys come from a phase 2 ceremony on top of the Perpetual Powers of Tau (`ppot_0080_15`, SHA-256
`4a8eb5a754ed4710d6ad603c2e1a89c72325a448e4474f8694d2c71c7c272f3d`): one contribution, then a public random beacon
(drand quicknet round `33771357`, 10 iterations). `ceremony/TRANSCRIPT.txt` holds the output of every step and
`ceremony/BEACON.txt` the beacon.

A fake proof is only possible if every contributor of both phases kept their secret. One honest contributor who discarded
theirs is enough, and the ceremony has only a few contributors in phase 2. Treat this as a launch-stage trust assumption.

| File | SHA-256 |
| :--- | :--- |
| `spend.zkey` | `7af9726baac52af45e061659065954293d0ce73fdd1022e5e615759888ca83c3` |
| `position.zkey` | `f4ca2f9a116e50817d012f719faefe739b27b76a6fa20cf780e217058d857468` |
| `spend.wasm` | `44144704f7eab6299dfc1d8cad0afc505666cbdd41befdea7ab84e236b6d02c4` |
| `position.wasm` | `1fabcb10ba8f1f29b7cf2332ae7704167008873e75212ffa4d1cffbf37a4b5be` |

The `.zkey` and `.wasm` files are about 17 MB, so they are served by the app and not stored here. Compare what you
download with these hashes.

## Check it yourself

Needs `circom` 2.2 (for the compile) and Node 20 or newer.

```bash
npm ci
npm run compile                       # circom: build/<circuit>.r1cs and build/<circuit>_js/<circuit>.wasm
node scripts/check-onchain.mjs        # the ceremony keys are inside the verifier contracts on chain 4663
```

```
spend: 0x89a0a54BEE97Dc19b3c66c91FE5325a0252f923C contains all 32 numbers of ceremony/spend.vkey.json
position: 0xD4e5386c08e9283072433148b7AAE9a36b0521bE contains all 26 numbers of ceremony/position.vkey.json
```

A Groth16 verifier keeps its key as constants in its bytecode, so the script looks for every number of the key there. The
compiled `spend.wasm` and `position.wasm` equal the published files byte for byte when compiled with circom `2.2.3`;
`npm test` checks the hashes above.

## Test

```bash
npm run prepare:test                  # compile and make throwaway keys in build/ (not the ceremony keys)
npm test
```

The circuit tests build a witness for valid and for invalid cases (a wrong spending key, a fake root, a fake path, a wrong
nullifier, unbalanced values, an overflowing amount, a double spend in one proof, a wrong token) and expect the invalid
ones to fail. The Groth16 tests prove with the throwaway keys, change one public input and expect the verifier to refuse.
`QUBRIX_LIVE=1 npm test` also compares the ceremony keys with the chain.

## Related

| Repository | What it holds |
| :--- | :--- |
| [contracts](https://github.com/Qubrix-apps/contracts) | The pool and the two verifiers made from these keys |
| [interfaces](https://github.com/Qubrix-apps/interfaces) | The ABI and the contract addresses |
| [docs](https://github.com/Qubrix-apps/docs) | How privacy works in Qubrix, and its limits |

## License

[MIT](LICENSE)
