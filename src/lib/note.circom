pragma circom 2.2.0;

include "circomlib/circuits/poseidon.circom";

// ownerPk = Poseidon(spendingKey)
template OwnerPk() {
    signal input spendingKey;
    signal output pk;
    component h = Poseidon(1);
    h.inputs[0] <== spendingKey;
    pk <== h.out;
}

// ownerHash = Poseidon(ownerPk, blinding)
// Split out so the contract can create output notes (collect/close) from `ownerHash`
// without knowing ownerPk / blinding: commitment = Poseidon(token, amount, ownerHash).
template OwnerHash() {
    signal input pk;
    signal input blinding;
    signal output out;
    component h = Poseidon(2);
    h.inputs[0] <== pk;
    h.inputs[1] <== blinding;
    out <== h.out;
}

// commitment = Poseidon(token, amount, Poseidon(ownerPk, blinding))
template NoteCommitment() {
    signal input token;
    signal input amount;
    signal input pk;
    signal input blinding;
    signal output commitment;

    component oh = OwnerHash();
    oh.pk <== pk;
    oh.blinding <== blinding;

    component h = Poseidon(3);
    h.inputs[0] <== token;
    h.inputs[1] <== amount;
    h.inputs[2] <== oh.out;
    commitment <== h.out;
}

// nullifier = Poseidon(commitment, spendingKey, leafIndex)
template Nullifier() {
    signal input commitment;
    signal input spendingKey;
    signal input leafIndex;
    signal output out;
    component h = Poseidon(3);
    h.inputs[0] <== commitment;
    h.inputs[1] <== spendingKey;
    h.inputs[2] <== leafIndex;
    out <== h.out;
}
