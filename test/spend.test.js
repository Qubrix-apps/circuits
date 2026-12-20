import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHasher, MerkleTree, toField, FIELD } from "../js/index.js";
import { witness, prove, hasZkey, vkey, snarkjs } from "./helpers.js";

const WETH = 0x7777n; // token id (in the contract: the address as a field)
const ACTION = 123456789n;
let h, tree, sk, pk, notes;

before(async () => {
  h = await createHasher();
  tree = new MerkleTree(h.H);
  sk = 1111n;
  pk = h.ownerPk(sk);
  // two notes owned by the user + one note of someone else in the tree
  notes = [
    { amount: 700n, blinding: 11n },
    { amount: 300n, blinding: 22n },
  ].map((n) => {
    const cm = h.commitment(WETH, n.amount, pk, n.blinding);
    return { ...n, cm, index: tree.insert(cm) };
  });
  tree.insert(h.commitment(WETH, 5n, h.ownerPk(9999n), 1n));
});

// default input: spend 700 + 300 -> 600 (to the recipient) + 350 (change), withdraw 50
function input(over = {}) {
  const recvPk = h.ownerPk(2222n);
  const outs = [
    { amount: 600n, pk: recvPk, blinding: 33n },
    { amount: 350n, pk, blinding: 44n },
  ];
  return {
    root: tree.root,
    publicAmount: toField(-50n),
    publicToken: WETH,
    actionHash: ACTION,
    inNullifier: notes.map((n) => h.nullifier(n.cm, sk, n.index)),
    outCommitment: outs.map((o) => h.commitment(WETH, o.amount, o.pk, o.blinding)),
    spendingKey: sk,
    inAmount: notes.map((n) => n.amount),
    inBlinding: notes.map((n) => n.blinding),
    inLeafIndex: notes.map((n) => n.index),
    inPathElements: notes.map((n) => tree.path(n.index)),
    outAmount: outs.map((o) => o.amount),
    outPk: outs.map((o) => o.pk),
    outBlinding: outs.map((o) => o.blinding),
    ...over,
  };
}

const rejects = (inp) => assert.rejects(witness("spend", inp));

test("valid: 2 note -> 2 note + withdraw", async () => {
  await witness("spend", input());
});

test("valid: deposit with a dummy input (amount 0, no Merkle)", async () => {
  const dummy = (i) => h.commitment(WETH, 0n, pk, 900n + BigInt(i));
  const outCm = h.commitment(WETH, 1000n, pk, 5n);
  const zeroCm = h.commitment(WETH, 0n, pk, 6n);
  await witness("spend", input({
    publicAmount: 1000n,
    inNullifier: [0, 1].map((i) => h.nullifier(dummy(i), sk, BigInt(i))),
    inAmount: [0n, 0n],
    inBlinding: [900n, 901n],
    inLeafIndex: [0n, 1n],
    inPathElements: [Array(20).fill(0n), Array(20).fill(0n)],
    outCommitment: [outCm, zeroCm],
    outAmount: [1000n, 0n],
    outPk: [pk, pk],
    outBlinding: [5n, 6n],
  }));
});

test("negative: wrong spending key", () => rejects(input({ spendingKey: 1112n })));

test("negative: fake root (note not in the tree)", () => rejects(input({ root: tree.root + 1n })));

test("negative: fake Merkle path", () => {
  const p = input();
  p.inPathElements[0] = [...p.inPathElements[0]];
  p.inPathElements[0][3] += 1n;
  return rejects(p);
});

test("negative: wrong nullifier", () => {
  const p = input();
  p.inNullifier = [p.inNullifier[0] + 1n, p.inNullifier[1]];
  return rejects(p);
});

test("negative: unbalanced values (output > input)", () => rejects(input({ publicAmount: toField(-49n) })));

test("negative: input amount raised", () => {
  const p = input();
  p.inAmount = [701n, 300n];
  return rejects(p);
});

test("negative: field overflow (a negative amount in disguise)", () => {
  // output 600 + (p - 1) with a public amount balancing in the field -> must be refused by the range check
  const p = input();
  const big = FIELD - 1n;
  p.outAmount = [600n, big];
  p.outCommitment = [p.outCommitment[0], h.commitment(WETH, big, pk, 44n)];
  p.publicAmount = toField(1000n - 600n - big);
  return rejects(p);
});

test("negative: double-spending the same note within one proof", () => {
  const n = notes[0];
  const nf = h.nullifier(n.cm, sk, n.index);
  return rejects(input({
    inNullifier: [nf, nf],
    inAmount: [n.amount, n.amount],
    inBlinding: [n.blinding, n.blinding],
    inLeafIndex: [n.index, n.index],
    inPathElements: [tree.path(n.index), tree.path(n.index)],
    publicAmount: toField(-450n),
  }));
});

test("negative: note token differs from publicToken", () => rejects(input({ publicToken: WETH + 1n })));

test("groth16: valid proof, then a public input is changed -> refused", { skip: !hasZkey("spend") && "run npm run prepare:test first" }, async () => {
  const vk = JSON.parse(readFileSync(vkey("spend")));
  const t0 = performance.now();
  const { proof, publicSignals } = await prove("spend", input());
  console.log(`  spend prove: ${(performance.now() - t0).toFixed(0)} ms`);
  assert.equal(await snarkjs.groth16.verify(vk, publicSignals, proof), true);

  // urutan public: root, publicAmount, publicToken, actionHash, inNullifier[2], outCommitment[2]
  for (const [i, name] of [[1, "publicAmount"], [3, "actionHash (recipient/relayer/fee)"], [6, "outCommitment"]]) {
    const tampered = [...publicSignals];
    tampered[i] = (BigInt(tampered[i]) + 1n).toString();
    assert.equal(await snarkjs.groth16.verify(vk, tampered, proof), false, name);
  }
});
