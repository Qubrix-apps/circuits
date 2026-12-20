// JS helpers that match the circuit exactly (used by tests, later also the web app & contract tests).
import { buildPoseidon } from "circomlibjs";

export const FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617n;
export const LEVELS = 20;

let poseidonP;
export async function getPoseidon() {
  poseidonP ??= buildPoseidon();
  const p = await poseidonP;
  return (...xs) => p.F.toObject(p(xs.map(BigInt)));
}

export async function createHasher() {
  const H = await getPoseidon();
  const ownerPk = (sk) => H(sk);
  const ownerHash = (pk, blinding) => H(pk, blinding);
  const commitment = (token, amount, pk, blinding) => H(token, amount, ownerHash(pk, blinding));
  const nullifier = (cm, sk, leafIndex) => H(cm, sk, leafIndex);
  const positionCommitment = (tokenId, pk, blinding) => H(tokenId, ownerHash(pk, blinding));
  return { H, ownerPk, ownerHash, commitment, nullifier, positionCommitment };
}

// Field value for a signed publicAmount (negative = leaving the pool).
export const toField = (x) => ((BigInt(x) % FIELD) + FIELD) % FIELD;

// Incremental Merkle tree, empty leaf = 0, zeros[i+1] = H(zeros[i], zeros[i]).
export class MerkleTree {
  constructor(H, levels = LEVELS) {
    this.H = H;
    this.levels = levels;
    this.zeros = [0n];
    for (let i = 0; i < levels; i++) this.zeros.push(H(this.zeros[i], this.zeros[i]));
    this.layers = Array.from({ length: levels + 1 }, () => []);
  }
  get root() {
    return this.layers[this.levels][0] ?? this.zeros[this.levels];
  }
  insert(leaf) {
    let idx = this.layers[0].length;
    const index = idx;
    this.layers[0].push(BigInt(leaf));
    for (let lvl = 0; lvl < this.levels; lvl++) {
      const p = idx >> 1;
      const l = this.layers[lvl][p * 2];
      const r = this.layers[lvl][p * 2 + 1] ?? this.zeros[lvl];
      this.layers[lvl + 1][p] = this.H(l, r);
      idx = p;
    }
    return index;
  }
  path(index) {
    const els = [];
    let idx = index;
    for (let lvl = 0; lvl < this.levels; lvl++) {
      els.push(this.layers[lvl][idx ^ 1] ?? this.zeros[lvl]);
      idx >>= 1;
    }
    return els;
  }
}
