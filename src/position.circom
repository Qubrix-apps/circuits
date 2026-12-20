pragma circom 2.2.0;

include "./lib/note.circom";

// Proof of position note ownership for increase / decrease / collect / close.
//   positionCommitment    = Poseidon(tokenId, Poseidon(ownerPk, blinding))     — stored in the contract for tokenId
//   newPositionCommitment = Poseidon(tokenId, Poseidon(ownerPk, newBlinding))  — the replacement (ignored on close)
// The (tokenId, ownerHash) form was chosen because tokenId is only known after the mint: on open, the client only
// sends ownerHash and the contract computes its commitment.
//   outOwnerHash          = Poseidon(ownerPk, outBlinding)             — the contract creates the output notes:
//                           Poseidon(token, amount, outOwnerHash) for each output token
// Replay is prevented because the contract replaces positionCommitment on every action (the old commitment no longer holds).
template Position() {
    // ---- public ----
    signal input tokenId;
    signal input positionCommitment;
    signal input newPositionCommitment;
    signal input outOwnerHash;
    signal input actionHash;

    // ---- private ----
    signal input spendingKey;
    signal input blinding;
    signal input newBlinding;
    signal input outBlinding;

    component pk = OwnerPk();
    pk.spendingKey <== spendingKey;

    component curOwner = OwnerHash();
    curOwner.pk <== pk.pk;
    curOwner.blinding <== blinding;
    component cur = Poseidon(2);
    cur.inputs[0] <== tokenId;
    cur.inputs[1] <== curOwner.out;
    cur.out === positionCommitment;

    component nxtOwner = OwnerHash();
    nxtOwner.pk <== pk.pk;
    nxtOwner.blinding <== newBlinding;
    component nxt = Poseidon(2);
    nxt.inputs[0] <== tokenId;
    nxt.inputs[1] <== nxtOwner.out;
    nxt.out === newPositionCommitment;

    component oh = OwnerHash();
    oh.pk <== pk.pk;
    oh.blinding <== outBlinding;
    oh.out === outOwnerHash;

    signal actionSquare;
    actionSquare <== actionHash * actionHash;
}

component main {public [tokenId, positionCommitment, newPositionCommitment, outOwnerHash, actionHash]} = Position();
