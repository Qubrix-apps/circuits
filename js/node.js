// Node only: location of the artifacts made by `npm run prepare:test` in this repository.
import { fileURLToPath } from "node:url";

/** @param {"spend" | "position"} circuit */
export function artifacts(circuit) {
  const f = (p) => fileURLToPath(new URL(`../build/${p}`, import.meta.url));
  return { wasm: f(`${circuit}_js/${circuit}.wasm`), zkey: f(`${circuit}.zkey`) };
}
