import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHasher } from "../js/index.js";
import { witness, prove, hasZkey, vkey, snarkjs } from "./helpers.js";

const TOKEN_ID = 4242n;
let h, sk, pk;

before(async () => {
  h = await createHasher();
  sk = 1111n;
  pk = h.ownerPk(sk);
});

function input(over = {}) {
  return {
    tokenId: TOKEN_ID,
    positionCommitment: h.positionCommitment(TOKEN_ID, pk, 10n),
    newPositionCommitment: h.positionCommitment(TOKEN_ID, pk, 20n),
    outOwnerHash: h.ownerHash(pk, 30n),
    actionHash: 987654321n,
    spendingKey: sk,
    blinding: 10n,
    newBlinding: 20n,
    outBlinding: 30n,
    ...over,
  };
}

const rejects = (inp) => assert.rejects(witness("position", inp));

test("valid: the owner of the position", () => witness("position", input()));

test("negative: someone else's spending key", () => rejects(input({ spendingKey: 2222n })));

test("negative: another tokenId (using your own position for another NFT)", () =>
  rejects(input({ tokenId: TOKEN_ID + 1n })));

test("negative: the new position is redirected to another owner", () =>
  rejects(input({ newPositionCommitment: h.positionCommitment(TOKEN_ID, h.ownerPk(2222n), 20n) })));

test("negative: the output note is redirected to another owner", () =>
  rejects(input({ outOwnerHash: h.ownerHash(h.ownerPk(2222n), 30n) })));

test("groth16: valid proof, then a public input is changed -> refused", { skip: !hasZkey("position") && "run npm run prepare:test first" }, async () => {
  const vk = JSON.parse(readFileSync(vkey("position")));
  const { proof, publicSignals } = await prove("position", input());
  assert.equal(await snarkjs.groth16.verify(vk, publicSignals, proof), true);
  // urutan: tokenId, positionCommitment, newPositionCommitment, outOwnerHash, actionHash
  for (let i = 0; i < 5; i++) {
    const t = [...publicSignals];
    t[i] = (BigInt(t[i]) + 1n).toString();
    assert.equal(await snarkjs.groth16.verify(vk, t, proof), false, `public[${i}]`);
  }
});
