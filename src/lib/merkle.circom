pragma circom 2.2.0;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/bitify.circom";

// Merkle root (Poseidon(2)) from a leaf + path. Bit i of leafIndex = the node's position at level i
// (0 = left, 1 = right). leafIndex is also used in the nullifier, so the path is bound to the nullifier.
template MerkleRoot(levels) {
    signal input leaf;
    signal input leafIndex;
    signal input pathElements[levels];
    signal output root;

    component bits = Num2Bits(levels);
    bits.in <== leafIndex;

    component h[levels];
    signal cur[levels + 1];
    signal left[levels];
    signal right[levels];
    cur[0] <== leaf;

    for (var i = 0; i < levels; i++) {
        // bit = 0: (cur, sibling) · bit = 1: (sibling, cur)
        left[i] <== cur[i] + bits.out[i] * (pathElements[i] - cur[i]);
        right[i] <== pathElements[i] + bits.out[i] * (cur[i] - pathElements[i]);
        h[i] = Poseidon(2);
        h[i].inputs[0] <== left[i];
        h[i].inputs[1] <== right[i];
        cur[i + 1] <== h[i].out;
    }
    root <== cur[levels];
}
