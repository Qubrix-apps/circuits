import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as snarkjs from "snarkjs";
import { VERIFIERS, getCode, keyNumbers, missing } from "../scripts/check-onchain.mjs";

const path = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const vkey = (c) => JSON.parse(readFileSync(path(`ceremony/${c}.vkey.json`), "utf8"));
const PUBLIC = { spend: 8, position: 5 }; // spend: root, publicAmount, publicToken, actionHash, 2 nullifiers, 2 commitments

for (const c of ["spend", "position"]) {
  test(`${c}: the ceremony key is a Groth16 key on bn128 with ${PUBLIC[c]} public inputs`, () => {
    const k = vkey(c);
    assert.equal(k.protocol, "groth16");
    assert.equal(k.curve, "bn128");
    assert.equal(k.nPublic, PUBLIC[c]);
    assert.equal(k.IC.length, PUBLIC[c] + 1);
  });

  test(`${c}: the compiled circuit has as many public inputs as the key`, { skip: !existsSync(path(`build/${c}.r1cs`)) && "run npm run compile first" }, async () => {
    const info = await snarkjs.r1cs.info(path(`build/${c}.r1cs`), { debug() {}, info() {}, warn() {}, error() {} });
    assert.equal(info.nOutputs + info.nPubInputs, vkey(c).nPublic);
  });

  test(`${c}: a key with one changed number is not found in the verifier code`, () => {
    const k = vkey(c);
    const code = "0x" + keyNumbers(k).map((n) => BigInt(n).toString(16).padStart(64, "0")).join("");
    assert.equal(missing(k, code).length, 0);
    const altered = { ...k, vk_alpha_1: [(BigInt(k.vk_alpha_1[0]) + 1n).toString(), k.vk_alpha_1[1], "1"] };
    assert.equal(missing(altered, code).length, 1);
  });
}

const published = Object.fromEntries(
  readFileSync(path("ceremony/FILES.sha256"), "utf8").trim().split("\n").map((l) => l.split(/\s+/).reverse()),
);

for (const c of ["spend", "position"]) {
  test(`${c}: the circuit compiles to the published witness generator`, { skip: !existsSync(path(`build/${c}_js/${c}.wasm`)) && "run npm run compile first" }, () => {
    const got = createHash("sha256").update(readFileSync(path(`build/${c}_js/${c}.wasm`))).digest("hex");
    assert.equal(got, published[`${c}.wasm`]);
  });
}

test("the ceremony transcript names the beacon of the beacon file", () => {
  const beacon = readFileSync(path("ceremony/BEACON.txt"), "utf8").match(/randomness\(sha256\) ([0-9a-f]{64})/)[1];
  assert.ok(readFileSync(path("ceremony/TRANSCRIPT.txt"), "utf8").includes(`beacon: ${beacon}`));
});

// Reads the chain, so it only runs when asked: QUBRIX_LIVE=1 npm test
test("the verifiers on chain 4663 contain the ceremony keys", { skip: !process.env.QUBRIX_LIVE }, async () => {
  for (const [c, address] of Object.entries(VERIFIERS)) {
    assert.deepEqual(missing(vkey(c), await getCode(process.env.QUBRIX_RPC || "https://rpc.mainnet.chain.robinhood.com", address)), [], c);
  }
});

import { after } from "node:test";
after(async () => {
  await globalThis.curve_bn128?.terminate();
});
