pragma circom 2.2.0;

include "circomlib/circuits/bitify.circom";
include "circomlib/circuits/comparators.circom";
include "./lib/note.circom";
include "./lib/merkle.circom";

// Spend 2-in / 2-out, satu token per proof.
//   sum(inAmount) + publicAmount == sum(outAmount)   (in the field)
//   publicAmount > 0 : deposit (value enters the pool)
//   publicAmount < 0 : value leaves (withdraw / to Uniswap), encoded as p - x; the contract checks its range.
// An input with amount 0 = dummy: the Merkle check is skipped, the nullifier is still published.
// Every input & output note uses token = publicToken.
template Spend(levels, nIns, nOuts) {
    // ---- public ----
    signal input root;
    signal input publicAmount;
    signal input publicToken;
    signal input actionHash;       // keccak(chainId, contract, action, params, recipient, relayer, fee, deadline) mod p
    signal input inNullifier[nIns];
    signal input outCommitment[nOuts];

    // ---- private ----
    signal input spendingKey;
    signal input inAmount[nIns];
    signal input inBlinding[nIns];
    signal input inLeafIndex[nIns];
    signal input inPathElements[nIns][levels];
    signal input outAmount[nOuts];
    signal input outPk[nOuts];
    signal input outBlinding[nOuts];

    component pk = OwnerPk();
    pk.spendingKey <== spendingKey;

    component inNote[nIns];
    component inNull[nIns];
    component inTree[nIns];
    component inRange[nIns];
    var sumIn = 0;

    for (var i = 0; i < nIns; i++) {
        inRange[i] = Num2Bits(248);
        inRange[i].in <== inAmount[i];

        inNote[i] = NoteCommitment();
        inNote[i].token <== publicToken;
        inNote[i].amount <== inAmount[i];
        inNote[i].pk <== pk.pk;
        inNote[i].blinding <== inBlinding[i];

        inNull[i] = Nullifier();
        inNull[i].commitment <== inNote[i].commitment;
        inNull[i].spendingKey <== spendingKey;
        inNull[i].leafIndex <== inLeafIndex[i];
        inNull[i].out === inNullifier[i];

        inTree[i] = MerkleRoot(levels);
        inTree[i].leaf <== inNote[i].commitment;
        inTree[i].leafIndex <== inLeafIndex[i];
        inTree[i].pathElements <== inPathElements[i];
        // amount != 0  =>  the root must match
        (inTree[i].root - root) * inAmount[i] === 0;

        sumIn += inAmount[i];
    }

    // nullifiers within one proof must differ (prevents a double-spend inside one tx)
    component same[nIns * (nIns - 1) / 2];
    var k = 0;
    for (var i = 0; i < nIns - 1; i++) {
        for (var j = i + 1; j < nIns; j++) {
            same[k] = IsEqual();
            same[k].in[0] <== inNullifier[i];
            same[k].in[1] <== inNullifier[j];
            same[k].out === 0;
            k++;
        }
    }

    component outNote[nOuts];
    component outRange[nOuts];
    var sumOut = 0;
    for (var i = 0; i < nOuts; i++) {
        outRange[i] = Num2Bits(248);
        outRange[i].in <== outAmount[i];

        outNote[i] = NoteCommitment();
        outNote[i].token <== publicToken;
        outNote[i].amount <== outAmount[i];
        outNote[i].pk <== outPk[i];
        outNote[i].blinding <== outBlinding[i];
        outNote[i].commitment === outCommitment[i];

        sumOut += outAmount[i];
    }

    sumIn + publicAmount === sumOut;

    // bind actionHash to the proof (without this constraint, public inputs could be swapped without invalidating the proof)
    signal actionSquare;
    actionSquare <== actionHash * actionHash;
}

component main {public [root, publicAmount, publicToken, actionHash, inNullifier, outCommitment]} = Spend(20, 2, 2);
