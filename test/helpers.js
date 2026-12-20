import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as snarkjs from "snarkjs";

const build = (f) => fileURLToPath(new URL(`../build/${f}`, import.meta.url));

export const wasm = (c) => build(`${c}_js/${c}.wasm`);
export const zkey = (c) => build(`${c}.zkey`);
export const vkey = (c) => build(`${c}.vkey.json`);
export const hasZkey = (c) => existsSync(zkey(c)) && existsSync(vkey(c));

const str = (v) => (Array.isArray(v) ? v.map(str) : v.toString());
const stringify = (input) => Object.fromEntries(Object.entries(input).map(([k, v]) => [k, str(v)]));

// Compute the witness; throws when any constraint (===) fails.
export async function witness(circuit, input) {
  const w = { type: "mem" };
  await snarkjs.wtns.calculate(stringify(input), wasm(circuit), w);
  return w;
}

export async function prove(circuit, input) {
  return snarkjs.groth16.fullProve(stringify(input), wasm(circuit), zkey(circuit));
}

export { snarkjs };

// snarkjs creates global curve worker threads; close them so the test process exits.
import { after } from "node:test";
after(async () => {
  await globalThis.curve_bn128?.terminate();
});
