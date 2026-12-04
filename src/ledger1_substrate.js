// src/ledger1_substrate.js
// Ledger 1: Zero-Float Q16.16 Fixed-Point Dynamical Substrate (FP_OPS = 0)
// Implements:
//   1. Cellular Sheaf Holonomy & Coboundary Friction (4-node cycle with non-trivial parallel transport)
//   2. Sparse CSR Lie Commutators ([A, B] = AB - BA) for order-sensitive drive conflict
//   3. 14-Bead 60Hz Störmer-Verlet Ribbon Settling
//   4. 18-Bit Alternating Causal Cellular Automaton + POPCOUNT_8 Trail + Coupled Fuel Decay
//   5. Deterministic SHA-256 Cryptographic State Receipts (Browser WebCrypto + Node crypto)

export const Q16_SHIFT = 16n;
export const Q16_ONE = 65536;          // 1.0 === 65536
export const Q16_MIN = -2147483648;    // -2^31
export const Q16_MAX = 2147483647;     //  2^31 - 1

export function sat32(valBig) {
  if (valBig > BigInt(Q16_MAX)) return Q16_MAX;
  if (valBig < BigInt(Q16_MIN)) return Q16_MIN;
  return Number(valBig);
}

export function mulQ16(a, b) {
  return sat32((BigInt(a) * BigInt(b)) >> Q16_SHIFT);
}

// 8-bit Hamming weight lookup table (POPCOUNT_8)
const POPCOUNT_8 = new Uint8Array(256);
for (let i = 0; i < 256; i++) {
  let c = 0;
  let v = i;
  while (v > 0) {
    c += v & 1;
    v >>= 1;
  }
  POPCOUNT_8[i] = c;
}

// Cross-environment deterministic SHA-256 hex digest (Node 20+ & Browser WebCrypto)
async function sha256Hex(byteArray) {
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const hashBuf = await globalThis.crypto.subtle.digest("SHA-256", byteArray);
    const bytes = new Uint8Array(hashBuf);
    let hex = "";
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, "0");
    }
    return hex;
  }
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(byteArray).digest("hex");
}

// Predefined non-commuting 3x3 Q16.16 CSR Drive Operators (A: Impulse/Assertion, B: Boundary/Reflection)
// [A, B] != 0 models order-sensitive cognitive tension ("socks before shoes")
export const DRIVE_OP_A = {
  n: 3,
  rowPtr: new Int32Array([0, 2, 4, 5]),
  colIdx: new Int32Array([0, 1, 1, 2, 2]),
  values: new Int32Array([
    65536,  32768,   // row 0: [1.0, 0.5, 0]
    65536,  49152,   // row 1: [0, 1.0, 0.75]
    65536            // row 2: [0, 0, 1.0]
  ])
};

export const DRIVE_OP_B = {
  n: 3,
  rowPtr: new Int32Array([0, 2, 4, 5]),
  colIdx: new Int32Array([0, 2, 0, 1, 2]),
  values: new Int32Array([
    65536, -32768,   // row 0: [1.0, 0, -0.5]
    32768,  65536,   // row 1: [0.5, 1.0, 0]
    65536            // row 2: [0, 0, 1.0]
  ])
};

// Multiply two sparse CSR Q16.16 matrices into a dense 3x3 Int32Array
function mulCsrDenseQ16(A, B) {
  const n = A.n;
  const out = new Int32Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let pA = A.rowPtr[i]; pA < A.rowPtr[i + 1]; pA++) {
      const k = A.colIdx[pA];
      const aVal = BigInt(A.values[pA]);
      for (let pB = B.rowPtr[k]; pB < B.rowPtr[k + 1]; pB++) {
        const j = B.colIdx[pB];
        const bVal = BigInt(B.values[pB]);
        const idx = i * n + j;
        out[idx] = sat32(BigInt(out[idx]) + ((aVal * bVal) >> Q16_SHIFT));
      }
    }
  }
  return out;
}

// Compute fixed-point Lie bracket [A, B]_Q16 = AB - BA and L1 conflict norm chi(A, B)
export function computeLieCommutatorQ16(opA, opB) {
  const ab = mulCsrDenseQ16(opA, opB);
  const ba = mulCsrDenseQ16(opB, opA);
  const bracket = new Int32Array(ab.length);
  let conflictNorm = 0n;
  for (let i = 0; i < ab.length; i++) {
    const diff = sat32(BigInt(ab[i]) - BigInt(ba[i]));
    bracket[i] = diff;
    conflictNorm += BigInt(Math.abs(diff));
  }
  return {
    bracket,
    conflictNorm: sat32(conflictNorm)
  };
}

// Apply a 3x3 CSR Q16.16 operator to a 3D Q16.16 drive vector
function applyCsrVecQ16(op, vec) {
  const n = op.n;
  const out = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    let acc = 0n;
    for (let p = op.rowPtr[i]; p < op.rowPtr[i + 1]; p++) {
      acc += (BigInt(op.values[p]) * BigInt(vec[op.colIdx[p]])) >> Q16_SHIFT;
    }
    out[i] = sat32(acc);
  }
  return out;
}

export class Ledger1Substrate {
  constructor() {
    this.tick = 0;

    // 1. Cellular Sheaf on 4-node cycle (v0 -> v1 -> v2 -> v3 -> v0), 2D stalk per node
    // Edge e3 (v3 -> v0) carries a non-trivial Q16.16 holonomy twist (cos/sin ~ 0.866 / 0.5)
    // so closed-loop traversal accumulates non-zero coboundary friction E_cob > 0.
    this.numNodes = 4;
    this.stalkDim = 2;
    this.sheafStalks = new Int32Array(this.numNodes * this.stalkDim);
    this.coboundaryEnergy = 0;

    // 2. Drive posture vector (3D Q16.16) & cumulative non-commutative Lie conflict
    this.driveVector = new Int32Array([32768, 32768, 32768]); // [0.5, 0.5, 0.5]
    this.commutatorConflict = 0;
    this.lastOperatorTag = "NONE";

    // 3. 14-bead 2D Störmer-Verlet ribbon chain (x, y current and previous in Q16.16)
    this.numBeads = 14;
    this.beadX = new Int32Array(this.numBeads);
    this.beadY = new Int32Array(this.numBeads);
    this.prevBeadX = new Int32Array(this.numBeads);
    this.prevBeadY = new Int32Array(this.numBeads);
    this.verletKineticEnergy = 0;

    // 4. 8x8 Causal Cellular Automaton (64-bit bitboard split into two 32-bit words) + 8-frame POPCOUNT trail
    this.caLow = 0x18244281 | 0;
    this.caHigh = 0x81422418 | 0;
    this.popcountTrail = new Uint8Array(8);
    this.caEntropyQ16 = 32768;

    // 5. Coupled Metabolic Fuel counter (starts at 1.0 === 65536)
    this.fuelQ16 = Q16_ONE;
    this.lastReceipt = "0".repeat(64);

    this.reset();
  }

  reset() {
    this.tick = 0;
    this.sheafStalks.fill(0);
    this.coboundaryEnergy = 0;
    this.driveVector.set(Array.of(32768, 32768, 32768));.)
    this.commutatorConflict = 0;
    this.lastOperatorTag = "NONE";

    // Initialize 14-bead ribbon vertically spaced by 0.125 (8192 in Q16.16)
    for (let i = 0; i < this.numBeads; i++) {
      this.beadX[i] = 0;
      this.beadY[i] = i * 8192;
      this.prevBeadX[i] = 0;
      this.prevBeadY[i] = i * 8192;
    }
    this.verletKineticEnergy = 0;

    this.caLow = 0x18244281 | 0;
    this.caHigh = 0x81422418 | 0;
    this.popcountTrail.fill(32);
    this.caEntropyQ16 = 32768;
    this.fuelQ16 = Q16_ONE;
  }

  // Evaluate coboundary discrepancy across 4-cycle with holonomy twist on edge (3 -> 0)
  // Twist matrix R_twist = [[56756, -32768], [32768, 56756]] (~30 deg rotation in Q16.16)
  _computeSheafStep(etaQ16 = 8192) {
    const s = this.sheafStalks;
    const grad = new Int32Array(this.numNodes * this.stalkDim);
    let energyAcc = 0n;
   
        // Standard identity restriction edges: (0->1), (1->2), (2->3)
    const idEdges = Array.of(
      Array.of(0, 1),
      Array.of(1, 2),
      Array.of(2, 3)
    );


    for (let e = 0; e < idEdges.length; e++) {
      const [u, v] = idEdges[e];
      const dx = sat32(BigInt(s[v * 2]) - BigInt(s[u * 2]));
      const dy = sat32(BigInt(s[v * 2 + 1]) - BigInt(s[u * 2 + 1]));
      energyAcc += ((BigInt(dx) * BigInt(dx)) >> Q16_SHIFT) + ((BigInt(dy) * BigInt(dy)) >> Q16_SHIFT);

      grad[v * 2] = sat32(BigInt(grad[v * 2]) + BigInt(dx));
      grad[v * 2 + 1] = sat32(BigInt(grad[v * 2 + 1]) + BigInt(dy));
      grad[u * 2] = sat32(BigInt(grad[u * 2]) - BigInt(dx));
      grad[u * 2 + 1] = sat32(BigInt(grad[u * 2 + 1]) - BigInt(dy));
    }

    // Twisted holonomy edge (3 -> 0): F_{3->0}(x_3) = R_twist * x_3
    const cos30 = 56756n; // round(cos(30 deg) * 65536)
    const sin30 = 32768n; // round(sin(30 deg) * 65536)
    const x3 = BigInt(s[6]);
    const y3 = BigInt(s[7]);
    const tx3 = sat32((cos30 * x3 - sin30 * y3) >> Q16_SHIFT);
    const ty3 = sat32((sin30 * x3 + cos30 * y3) >> Q16_SHIFT);

    const dxTwist = sat32(BigInt(s[0]) - BigInt(tx3));
    const dyTwist = sat32(BigInt(s[1]) - BigInt(ty3));
    energyAcc += ((BigInt(dxTwist) * BigInt(dxTwist)) >> Q16_SHIFT) +
                 ((BigInt(dyTwist) * BigInt(dyTwist)) >> Q16_SHIFT);

    grad[0] = sat32(BigInt(grad[0]) + BigInt(dxTwist));
    grad[1] = sat32(BigInt(grad[1]) + BigInt(dyTwist));
    // Adjoint transport R_twist^T * delta_twist back onto node 3
    const adjX = sat32((cos30 * BigInt(dxTwist) + sin30 * BigInt(dyTwist)) >> Q16_SHIFT);
    const adjY = sat32((-sin30 * BigInt(dxTwist) + cos30 * BigInt(dyTwist)) >> Q16_SHIFT);
    grad[6] = sat32(BigInt(grad[6]) - BigInt(adjX));
    grad[7] = sat32(BigInt(grad[7]) - BigInt(adjY));

    // Apply bounded Laplacian diffusion step
    for (let i = 0; i < s.length; i++) {
      const delta = (BigInt(etaQ16) * BigInt(grad[i])) >> Q16_SHIFT;
      s[i] = sat32(BigInt(s[i]) - delta);
    }

    this.coboundaryEnergy = sat32(energyAcc);
  }

  // Advance 14-bead damped Störmer-Verlet chain (damping = 0.92 -> 60293 in Q16.16)
  _stepVerletRibbon(impulseXQ16 = 0, impulseYQ16 = 0) {
    const dampingQ16 = 60293;
    const restLenQ16 = 8192;

    // Anchor bead 0 receives external stimulus impulse + gentle restoring spring toward origin
    const restoreX = -mulQ16(this.beadX[0], 4096);
    const restoreY = -mulQ16(this.beadY[0], 4096);
    const vx0 = mulQ16(sat32(BigInt(this.beadX[0]) - BigInt(this.prevBeadX[0])), dampingQ16);
    const vy0 = mulQ16(sat32(BigInt(this.beadY[0]) - BigInt(this.prevBeadY[0])), dampingQ16);

    this.prevBeadX[0] = this.beadX[0];
    this.prevBeadY[0] = this.beadY[0];
    this.beadX[0] = sat32(BigInt(this.beadX[0]) + BigInt(vx0) + BigInt(impulseXQ16) + BigInt(restoreX));
    this.beadY[0] = sat32(BigInt(this.beadY[0]) + BigInt(vy0) + BigInt(impulseYQ16) + BigInt(restoreY));

    // Free beads 1..13 integrate momentum + gentle downward gravity (256 Q16)
    for (let i = 1; i < this.numBeads; i++) {
      const vx = mulQ16(sat32(BigInt(this.beadX[i]) - BigInt(this.prevBeadX[i])), dampingQ16);
      const vy = mulQ16(sat32(BigInt(this.beadY[i]) - BigInt(this.prevBeadY[i])), dampingQ16);
      this.prevBeadX[i] = this.beadX[i];
      this.prevBeadY[i] = this.beadY[i];
      this.beadX[i] = sat32(BigInt(this.beadX[i]) + BigInt(vx));

this.beadY[i] = sat32(BigInt(this.beadY[i]) + BigInt(vy) + 256n);
}
// Distance-constraint relaxation pass (integer Manhattan/octagonal approximation, zero sqrt)
for (let iter = 0; iter < 2; iter++) {
for (let i = 1; i < this.numBeads; i++) {
const dx = BigInt(this.beadX[i]) - BigInt(this.beadX[i - 1]);
const dy = BigInt(this.beadY[i]) - BigInt(this.beadY[i - 1]);
const adx = dx < 0n ? -dx : dx;
const ady = dy < 0n ? -dy : dy;
const approxDist = (adx > ady ? adx + (ady >> 1n) : ady + (adx >> 1n)) || 1n;
const diff = approxDist - BigInt(restLenQ16);
const corrX = (dx * diff) / (approxDist * 2n);
const corrY = (dy * diff) / (approxDist * 2n);
this.beadX[i] = sat32(BigInt(this.beadX[i]) - corrX);
this.beadY[i] = sat32(BigInt(this.beadY[i]) - corrY);
if (i > 1) {
this.beadX[i - 1] = sat32(BigInt(this.beadX[i - 1]) + corrX);
this.beadY[i - 1] = sat32(BigInt(this.beadY[i - 1]) + corrY);
}
}
}
// Compute total discrete kinetic energy sum(|v_x| + |v_y|)
let ke = 0n;
for (let i = 0; i < this.numBeads; i++) {
ke += BigInt(Math.abs(this.beadX[i] - this.prevBeadX[i])) +
BigInt(Math.abs(this.beadY[i] - this.prevBeadY[i]));
}
this.verletKineticEnergy = sat32(ke);
}
// Advance 8x8 Causal CA via alternating 18-bit XOR/shift rule + POPCOUNT_8 entropy tracking
_stepCausalCA() {
const phase = this.tick & 1;
let lo = this.caLow >>> 0;
let hi = this.caHigh >>> 0;
if (phase === 0) {
const nextLo = (lo ^ ((lo << 3) | (hi >>> 29)) ^ (hi >>> 5)) >>> 0;
const nextHi = (hi ^ ((hi << 5) | (lo >>> 27)) ^ (lo >>> 3)) >>> 0;
this.caLow = nextLo | 0;
this.caHigh = nextHi | 0;
} else {
const nextLo = (lo ^ (lo >>> 7) ^ ((hi << 11) | (lo >>> 21))) >>> 0;
const nextHi = (hi ^ (hi >>> 11) ^ ((lo << 7) | (hi >>> 25))) >>> 0;
this.caLow = nextLo | 0;
this.caHigh = nextHi | 0;
}
// Count set bits across 64-bit board via POPCOUNT_8
const b0 = POPCOUNT_8[this.caLow & 0xff];
const b1 = POPCOUNT_8[(this.caLow >>> 8) & 0xff];
const b2 = POPCOUNT_8[(this.caLow >>> 16) & 0xff];
const b3 = POPCOUNT_8[(this.caLow >>> 24) & 0xff];
const b4 = POPCOUNT_8[this.caHigh & 0xff];
const b5 = POPCOUNT_8[(this.caHigh >>> 8) & 0xff];
const b6 = POPCOUNT_8[(this.caHigh >>> 16) & 0xff];
const b7 = POPCOUNT_8[(this.caHigh >>> 24) & 0xff];
const activeBits = b0 + b1 + b2 + b3 + b4 + b5 + b6 + b7;
// Shift 8-frame POPCOUNT_8 trail
for (let i = 7; i > 0; i--) {
this.popcountTrail[i] = this.popcountTrail[i - 1];
}
this.popcountTrail[0] = activeBits;
// Compute bounded entropy proxy in Q16.16: 65536 - |activeBits - 32| * 2048
const balanceError = Math.abs(activeBits - 32);
this.caEntropyQ16 = Math.max(0, Q16_ONE - balanceError * 2048);
}
/**
• Advance Ledger 1 by a single deterministic Q16.16 tick.
• @param {Object} stimulus
• @param {number} [stimulus.nodeIndex=0] - Target sheaf node (0..3)
• @param {number} [stimulus.deltaXQ16=0] - Sheaf stalk X perturbation (Q16.16)
• @param {number} [stimulus.deltaYQ16=0] - Sheaf stalk Y perturbation (Q16.16)
• @param {"A"|"B"|null} [stimulus.driveOp=null] - Non-commuting CSR drive operator
• @param {number} [stimulus.fuelRechargeQ16=0] - Optional metabolic recharge
*/
step(stimulus = {}) {
const {
nodeIndex = 0,
deltaXQ16 = 0,
deltaYQ16 = 0,
driveOp = null,
fuelRechargeQ16 = 0
} = stimulus;
this.tick += 1;
// 1. Inject stimulus onto target sheaf stalk & diffuse
if (deltaXQ16 !== 0 || deltaYQ16 !== 0) {
const idx = (nodeIndex & 3) * 2;
this.sheafStalks[idx] = sat32(BigInt(this.sheafStalks[idx]) + BigInt(deltaXQ16));
this.sheafStalks[idx + 1] = sat32(BigInt(this.sheafStalks[idx + 1]) + BigInt(deltaYQ16));
}
this._computeSheafStep(8192);
// 2. Apply non-commuting CSR drive operator if triggered
if (driveOp === "A") {
this.driveVector = applyCsrVecQ16(DRIVE_OP_A, this.driveVector);
if (this.lastOperatorTag === "B") {
const { conflictNorm } = computeLieCommutatorQ16(DRIVE_OP_B, DRIVE_OP_A);
this.commutatorConflict = sat32(BigInt(this.commutatorConflict) + BigInt(conflictNorm));
}
this.lastOperatorTag = "A";
} else if (driveOp === "B") {
this.driveVector = applyCsrVecQ16(DRIVE_OP_B, this.driveVector);
if (this.lastOperatorTag === "A") {
const { conflictNorm } = computeLieCommutatorQ16(DRIVE_OP_A, DRIVE_OP_B);
this.commutatorConflict = sat32(BigInt(this.commutatorConflict) + BigInt(conflictNorm));
}
this.lastOperatorTag = "B";
} else {
// Gradual conflict relaxation during neutral ticks
this.commutatorConflict = mulQ16(this.commutatorConflict, 64225); // * 0.98
}
// 3. Step 14-bead Störmer-Verlet chain
this._stepVerletRibbon(deltaXQ16 >> 2, deltaYQ16 >> 2);
// 4. Step 18-bit Causal CA + POPCOUNT_8 trail
this._stepCausalCA();
// 5. Coupled metabolic fuel decay (-64 Q16/tick) + optional recharge
const decayed = BigInt(this.fuelQ16) - 64n + BigInt(fuelRechargeQ16);
this.fuelQ16 = Math.max(0, Math.min(Q16_ONE, sat32(decayed)));
return this.snapshot();
}
// Read-only state projection pi_ro(S_t) passed to Salience/PHX and Ledger 2
snapshot() {
return Object.freeze({
tick: this.tick,
sheafStalks: new Int32Array(this.sheafStalks),
coboundaryEnergy: this.coboundaryEnergy,
driveVector: new Int32Array(this.driveVector),
commutatorConflict: this.commutatorConflict,
lastOperatorTag: this.lastOperatorTag,
beadX: new Int32Array(this.beadX),
beadY: new Int32Array(this.beadY),
verletKineticEnergy: this.verletKineticEnergy,
caLow: this.caLow,
caHigh: this.caHigh,
popcountTrail: new Uint8Array(this.popcountTrail),
caEntropyQ16: this.caEntropyQ16,
fuelQ16: this.fuelQ16
});
}
// Compute deterministic 64-char SHA-256 cryptographic receipt of full Ledger 1 state
async computeReceipt() {
const buf = new ArrayBuffer(4 + 32 + 12 + 4 + 56 + 56 + 16);
const view = new DataView(buf);
let offset = 0;
view.setInt32(offset, this.tick, true); offset += 4;
for (let i = 0; i < this.sheafStalks.length; i++) {
view.setInt32(offset, this.sheafStalks[i], true); offset += 4;
}
for (let i = 0; i < this.driveVector.length; i++) {
view.setInt32(offset, this.driveVector[i], true); offset += 4;
}
view.setInt32(offset, this.commutatorConflict, true); offset += 4;
for (let i = 0; i < this.numBeads; i++) {
view.setInt32(offset, this.beadX[i], true); offset += 4;
}
for (let i = 0; i < this.numBeads; i++) {
view.setInt32(offset, this.beadY[i], true); offset += 4;
}
view.setInt32(offset, this.caLow, true); offset += 4;
view.setInt32(offset, this.caHigh, true); offset += 4;
view.setInt32(offset, this.fuelQ16, true); offset += 4;
view.setInt32(offset, this.coboundaryEnergy, true); offset += 4;
this.lastReceipt = await sha256Hex(new Uint8Array(buf));
return this.lastReceipt;
}
}

