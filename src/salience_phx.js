// src/salience_phx.js
// Sovereign Salience & PHX 0x62 Monologue Router (FP_OPS = 0)
// Consumes read-only Ledger 1 snapshot pi_ro(S_t) and produces:
//   1. M4ND4L0R4 64-petal salience energy & adaptive binary mask m_t in {0, 1}^64
//   2. 8x8 balanced-ternary Essence matrix E_t in {-1, 0, +1}^(8x8)
//   3. Zero-float Information-Gain Epistemic Score J_IG(t) in Q16.16
//   4. Dyad-mapping 3-Voice Council weights + PHX 0x62 binary/JSON monologue trace
//   5. Tamper-evident MEM8 SHA-256 hash-chained journal log

import { Q16_ONE, Q16_SHIFT, sat32, mulQ16 } from "./ledger1_substrate.js";

// Cross-environment deterministic SHA-256 hex digest (Node 20+ & Browser WebCrypto)
async function sha256String(str) {
  const bytes = new TextEncoder().encode(str);
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const hashBuf = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    const out = new Uint8Array(hashBuf);
    let hex = "";
    for (let i = 0; i < out.length; i++) {
      hex += out[i].toString(16).padStart(2, "0");
    }
    return hex;
  }
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(bytes).digest("hex");
}

// Integer base-2 logarithm floor in Q16.16: returns floor(log2(x)) * 65536 + fractional bit-shift approx
// Strictly zero floating-point operations (FP_OPS = 0)
export function log2Q16(xInt) {
  if (xInt <= 0) return -16 * Q16_ONE;
  let v = BigInt(xInt);
  let msb = 0;
  let temp = v;
  while (temp > 1n) {
    temp >>= 1n;
    msb++;
  }
  // Linear mantissa interpolation: (v - 2^msb) / 2^msb in Q16.16
  const base = 1n << BigInt(msb);
  const fracQ16 = Number(((v - base) << Q16_SHIFT) >> BigInt(msb));
  // Offset by 16 because Q16_ONE === 2^16 corresponds to log2(1.0) = 0
  return (msb - 16) * Q16_ONE + fracQ16;
}

export class SaliencePhxRouter {
  constructor() {
    this.petalEnergies = new Int32Array(64);
    this.petalMask = new Uint8Array(64);
    this.priorDistQ16 = new Int32Array(64);
    this.essenceMatrix = new Int8Array(64); // 8x8 balanced ternary {-1, 0, +1}
    this.mem8HeadHash = "0".repeat(64);
    this.journal = [];
    this.reset();
  }

  reset() {
    this.petalEnergies.fill(1024);
    this.petalMask.fill(0);
    // Uniform prior distribution over 64 petals: 65536 / 64 = 1024
    this.priorDistQ16.fill(1024);
    this.essenceMatrix.fill(0);
    this.mem8HeadHash = "0".repeat(64);
    this.journal = [];
  }

  /**
   * Evaluate M4ND4L0R4 64-petal salience, 8x8 Essence matrix, J_IG score, and PHX 0x62 packet.
   * @param {Object} snap - Read-only snapshot from Ledger1Substrate.snapshot()
   * @param {string} receipt - 64-char SHA-256 receipt from Ledger1Substrate.computeReceipt()
   */
  evaluate(snap, receipt) {
    // 1. Project Ledger 1 state across 64 radial petals in Q16.16
    let totalEnergy = 0n;
    let maxPetal = 0;

    for (let p = 0; p < 64; p++) {
      const sector = p & 3; // maps to 4 sheaf nodes
      const stalkX = Math.abs(snap.sheafStalks[sector * 2]);
      const stalkY = Math.abs(snap.sheafStalks[sector * 2 + 1]);
      const beadIdx = p % snap.beadX.length;
      const beadDisp = Math.abs(snap.beadX[beadIdx]) + (Math.abs(snap.beadY[beadIdx]) >> 2);

      // CA bit activation for petal p
      const bit = p < 32
        ? ((snap.caLow >>> p) & 1)
        : ((snap.caHigh >>> (p - 32)) & 1);
      const caBoost = bit ? 4096 : 0;

      // Commutator conflict adds focused tension onto odd-harmonic boundary petals (p % 4 === 1)
      const conflictBoost = (p % 4 === 1) ? (snap.commutatorConflict >> 2) : 0;

      const energy = sat32(
        BigInt(stalkX >> 1) +
        BigInt(stalkY >> 1) +
        BigInt(beadDisp >> 2) +
        BigInt(caBoost) +
        BigInt(conflictBoost) +
        512n // floor so distribution never divides by zero
      );

      this.petalEnergies[p] = energy;
      totalEnergy += BigInt(energy);
      if (energy > maxPetal) maxPetal = energy;
    }

    // 2. Adaptive salience threshold tau_sal(t) and binary mask m_t in {0, 1}^64
    const meanPetal = Number(totalEnergy / 64n);
    const focusTerm = mulQ16(24576, maxPetal); // 0.375 * maxPetal
    const thresholdQ16 = sat32(BigInt(meanPetal) + BigInt(focusTerm));

    let activePetals = 0;
    let dominantPetal = 0;
    let dominantEnergy = -1;

    for (let p = 0; p < 64; p++) {
      const e = this.petalEnergies[p];
      if (e >= thresholdQ16) {
        this.petalMask[p] = 1;
        activePetals++;
      } else {
        this.petalMask[p] = 0;
      }
      if (e > dominantEnergy) {
        dominantEnergy = e;
        dominantPetal = p;
      }
    }

    // 3. Normalize current petal distribution P_t(p) in Q16.16 and compute J_IG(t)
    const currDistQ16 = new Int32Array(64);
    let klAccQ16 = 0n;
    let entropyAccQ16 = 0n;

    for (let p = 0; p < 64; p++) {
      const probQ16 = Math.max(1, Number((BigInt(this.petalEnergies[p]) << Q16_SHIFT) / totalEnergy));
      currDistQ16[p] = probQ16;

      const priorQ16 = Math.max(1, this.priorDistQ16[p]);
      const logP = log2Q16(probQ16);
      const logPrior = log2Q16(priorQ16);

      // D_KL(P_t || P_{t-1}) += P_t * (log2(P_t) - log2(P_{t-1}))
      klAccQ16 += (BigInt(probQ16) * BigInt(logP - logPrior)) >> Q16_SHIFT;
      // H(P_t) += -P_t * log2(P_t)
      entropyAccQ16 += (BigInt(probQ16) * BigInt(-logP)) >> Q16_SHIFT;
    }

    // Normalized entropy H_norm in [0, Q16_ONE] (max log2(64) = 6.0 -> 393216 in Q16.16)
    const normEntropyQ16 = Math.min(Q16_ONE, Number((entropyAccQ16 << Q16_SHIFT) / 393216n));
    // J_IG(t) = D_KL - 0.5 * (H_norm - 0.5) so focused novelty > 0 and diffuse ambiguity < 0
    const uncertaintyPenalty = mulQ16(32768, normEntropyQ16 - 32768);
    const jIgQ16 = sat32(klAccQ16 - BigInt(uncertaintyPenalty));

    // Update prior distribution via exponential moving average (0.75 * prior + 0.25 * curr)
    for (let p = 0; p < 64; p++) {
      this.priorDistQ16[p] = sat32(
        ((BigInt(this.priorDistQ16[p]) * 3n) + BigInt(currDistQ16[p])) >> 2n
      );
    }

    // 4. Construct 8x8 balanced-ternary Essence matrix E_t in {-1, 0, +1}^(8x8)
    let posCount = 0;
    let negCount = 0;
    for (let i = 0; i < 64; i++) {
      const stalkSign = snap.sheafStalks[(i & 3) * 2] - snap.sheafStalks[(i & 3) * 2 + 1];
      if (this.petalMask[i] === 1 && stalkSign >= 0) {
        this.essenceMatrix[i] = 1;
        posCount++;
      } else if (this.petalMask[i] === 1 && stalkSign < 0) {
        this.essenceMatrix[i] = -1;
        negCount++;
      } else {
        this.essenceMatrix[i] = 0;
      }
    }

    // 5. Dyad-Mapping 3-Voice Council Weights (sum === 65536)
    // Voices: [Drive/Impulse, Boundary/Constraint, Synthesis/Integration]
    const rawDrive = Math.max(1024, snap.driveVector[0]);
    const rawBound = Math.max(1024, snap.driveVector[1] + (snap.commutatorConflict >> 1));
    const rawSynth = Math.max(1024, snap.driveVector[2] + (snap.fuelQ16 >> 2));
    const councilSum = BigInt(rawDrive + rawBound + rawSynth);

    const wDrive = Number((BigInt(rawDrive) << Q16_SHIFT) / councilSum);
    const wBound = Number((BigInt(rawBound) << Q16_SHIFT) / councilSum);
    const wSynth = Q16_ONE - wDrive - wBound; // exact partition of unity

    // Crisis-support guard interlock (triggers if commutator conflict > 1.5 or fuel < 0.125)
    const crisisGuardActive = snap.commutatorConflict > 98304 || snap.fuelQ16 < 8192;

    const phxPacket = Object.freeze({
      magic: 0x62,
      tick: snap.tick,
      dominantPetal,
      activePetals,
      thresholdQ16,
      jIgQ16,
      normEntropyQ16,
      council: {
        driveQ16: wDrive,
        boundQ16: wBound,
        synthQ16: wSynth
      },
      essenceStats: { posCount, negCount, zeroCount: 64 - posCount - negCount },
      crisisGuardActive,
      ledger1Receipt: receipt
    });

    return Object.freeze({
      petalEnergies: new Int32Array(this.petalEnergies),
      petalMask: new Uint8Array(this.petalMask),
      essenceMatrix: new Int8Array(this.essenceMatrix),
      phxPacket
    });
  }

  // Append an immutable entry to the tamper-evident MEM8 hash-chained journal
  async commitMem8(phxPacket, userNote = "") {
    const payload = JSON.stringify({
      prev: this.mem8HeadHash,
      phx: phxPacket,
      note: userNote
    });
    const entryHash = await sha256String(payload);
    this.mem8HeadHash = entryHash;
    const record = Object.freeze({
      index: this.journal.length,
      entryHash,
      prevHash: this.journal.length > 0 ? this.journal[this.journal.length - 1].entryHash : "0".repeat(64),
      phx: phxPacket,
      note: userNote
    });
    this.journal.push(record);
    return record;
  }
}
