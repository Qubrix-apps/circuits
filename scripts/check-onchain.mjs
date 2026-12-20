// Checks that the verification keys of the ceremony are the ones inside the verifier contracts on Robinhood Chain.
// A Groth16 verifier keeps its key as constants in the bytecode, so every number of the key must appear there.
//
//   node scripts/check-onchain.mjs [rpc url]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const rpc = process.argv[2] || "https://rpc.mainnet.chain.robinhood.com";
export const VERIFIERS = {
  spend: "0x89a0a54BEE97Dc19b3c66c91FE5325a0252f923C",
  position: "0xD4e5386c08e9283072433148b7AAE9a36b0521bE",
};

const hex32 = (n) => BigInt(n).toString(16).padStart(64, "0");

/** Every number of a verification key: alpha (G1), beta, gamma, delta (G2) and the IC points (G1). */
export function keyNumbers(vkey) {
  const out = [];
  const walk = (v) => (Array.isArray(v) ? v.forEach(walk) : out.push(v));
  for (const k of ["vk_alpha_1", "vk_beta_2", "vk_gamma_2", "vk_delta_2", "IC"]) walk(vkey[k]);
  // the last coordinate of a projective point (1 or [1, 0]) is not stored in the contract
  return out.filter((n) => BigInt(n) > 1n);
}

export async function getCode(url, address) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [address, "latest"] }),
  });
  const j = await res.json();
  if (j.error) throw new Error(j.error.message);
  return j.result.toLowerCase();
}

export function missing(vkey, code) {
  return keyNumbers(vkey).filter((n) => !code.includes(hex32(n)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let failed = false;
  for (const [name, address] of Object.entries(VERIFIERS)) {
    const vkey = JSON.parse(readFileSync(`${root}ceremony/${name}.vkey.json`, "utf8"));
    const gone = missing(vkey, await getCode(rpc, address));
    console.log(`${name}: ${address} ${gone.length === 0 ? `contains all ${keyNumbers(vkey).length} numbers of ceremony/${name}.vkey.json` : `is MISSING ${gone.length} numbers of the key`}`);
    if (gone.length) failed = true;
  }
  if (failed) process.exitCode = 1;
}
