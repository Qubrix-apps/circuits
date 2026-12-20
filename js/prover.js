// Proof builder (snarkjs Groth16) + formatting for the ShieldedPool contract. Runs in Node & the browser.
// `files` = {wasm, zkey}: paths (Node, see ./node.js) or URLs (browser).
import * as snarkjs from "snarkjs";
import { createHasher } from "./index.js";

const str = (v) => (Array.isArray(v) ? v.map(str) : v.toString());
const stringify = (input) => Object.fromEntries(Object.entries(input).map(([k, v]) => [k, str(v)]));

/** Format a snarkjs proof as the arguments of the Solidity verifier (the b coordinates are swapped). */
export function toSolidityProof(p) {
  const b = BigInt;
  return {
    a: [b(p.pi_a[0]), b(p.pi_a[1])],
    b: [
      [b(p.pi_b[0][1]), b(p.pi_b[0][0])],
      [b(p.pi_b[1][1]), b(p.pi_b[1][0])],
    ],
    c: [b(p.pi_c[0]), b(p.pi_c[1])],
  };
}

/**
 * Proof spend 2-in/2-out.
 * @param {object} o
 * @param {import("./index.js").MerkleTree} o.tree  local tree identical to the onchain one
 * @param {bigint} o.token          token address as a field
 * @param {bigint} o.publicAmount   from the contract's `toPublicAmount`
 * @param {bigint} o.actionHash     from the contract's `transactHash` / `openHash` / ...
 * @param {bigint} o.sk             spending key
 * @param {{amount: bigint, blinding: bigint, index: number|bigint}[]} o.ins   amount 0 = dummy
 * @param {{amount: bigint, pk: bigint, blinding: bigint}[]} o.outs
 * @param {{wasm: string, zkey: string}} o.files
 */
export async function proveSpend({ tree, token, publicAmount, actionHash, sk, ins, outs, files }) {
  const h = await createHasher();
  const pk = h.ownerPk(sk);
  const t = BigInt(token);
  const insX = ins.map((i) => {
    const cm = h.commitment(t, i.amount, pk, i.blinding);
    return { ...i, nf: h.nullifier(cm, sk, BigInt(i.index)), path: tree.path(Number(i.index)) };
  });
  const outCms = outs.map((o) => h.commitment(t, o.amount, o.pk, o.blinding));
  const input = {
    root: tree.root,
    publicAmount,
    publicToken: t,
    actionHash,
    inNullifier: insX.map((i) => i.nf),
    outCommitment: outCms,
    spendingKey: sk,
    inAmount: insX.map((i) => i.amount),
    inBlinding: insX.map((i) => i.blinding),
    inLeafIndex: insX.map((i) => BigInt(i.index)),
    inPathElements: insX.map((i) => i.path),
    outAmount: outs.map((o) => o.amount),
    outPk: outs.map((o) => o.pk),
    outBlinding: outs.map((o) => o.blinding),
  };
  const { proof } = await snarkjs.groth16.fullProve(stringify(input), files.wasm, files.zkey);
  return {
    proof: toSolidityProof(proof),
    root: input.root,
    token: t,
    nullifiers: input.inNullifier,
    outCommitments: outCms,
  };
}

/**
 * Position ownership proof for increase / decrease / collect / close.
 * @param {object} o
 * @param {bigint} o.tokenId
 * @param {bigint} o.sk
 * @param {bigint} o.blinding     current position blinding
 * @param {bigint} o.newBlinding  new position blinding
 * @param {bigint} o.outBlinding  blinding for the output note (outOwnerHash)
 * @param {bigint} o.actionHash
 * @param {{wasm: string, zkey: string}} o.files
 */
export async function provePosition({ tokenId, sk, blinding, newBlinding, outBlinding, actionHash, files }) {
  const h = await createHasher();
  const pk = h.ownerPk(sk);
  const id = BigInt(tokenId);
  const input = {
    tokenId: id,
    positionCommitment: h.positionCommitment(id, pk, blinding),
    newPositionCommitment: h.positionCommitment(id, pk, newBlinding),
    outOwnerHash: h.ownerHash(pk, outBlinding),
    actionHash,
    spendingKey: sk,
    blinding,
    newBlinding,
    outBlinding,
  };
  const { proof } = await snarkjs.groth16.fullProve(stringify(input), files.wasm, files.zkey);
  return {
    proof: toSolidityProof(proof),
    tokenId: id,
    newPositionCommitment: input.newPositionCommitment,
    outOwnerHash: input.outOwnerHash,
  };
}

/** Close the snarkjs worker threads so the Node process can exit. */
export async function shutdownProver() {
  await globalThis.curve_bn128?.terminate();
}
