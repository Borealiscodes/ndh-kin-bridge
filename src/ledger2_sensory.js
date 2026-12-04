// src/ledger2_sensory.js
// Ledger 2: Read-Only Multimodal Sensory & Accessibility Projection
// Implements ndh-game-dev-kit Modules 07 & 08 + kin.8b.is Visualizers:
//   1. Module 07 Sensory Regulation Envelope:
//      - Hard low-pass acoustic ceiling (MAX_AUDIO_HZ = 850 Hz)
//      - Zero-strobe frame luminance delta clamp (MAX_LUMA_DELTA = 0.08)
//   2. Module 08 Non-Visual Spatial & State Bridge:
//      - Ternary spatial bearing {-1, 0, +1}
//      - 5-cell Unicode Braille radar bar (U+2800..U+28FF)
//      - WAI-ARIA polite live status narration
//      - Slew-rate-limited haptic actuator envelope
//   3. Browser HTML5 <canvas> M4ND4L0R4 64-petal dial & 8x8 Essence ternary matrix

import { Q16_ONE } from "./ledger1_substrate.js";

export const MAX_AUDIO_HZ = 850;
export const MIN_AUDIO_HZ = 110;
export const MAX_LUMA_DELTA = 0.08;
export const MAX_HAPTIC_SLEW = 0.08; // max amplitude delta per frame

// 8-dot Unicode Braille vertical fill progression (0..4 levels per cell)
const BRAILLE_LEVELS = [
  "\u2800", // ⠀ (empty)
  "\u28C0", // ⣀ (bottom row)
  "\u28E4", // ⣤ (bottom 2 rows)
  "\u28F6", // ⣶ (bottom 3 rows)
  "\u28FF"  // ⣿ (all 4 rows)
];

export class Ledger2SensoryBridge {
  constructor() {
    this.prevLuma = 0.18;
    this.prevHaptic = 0.0;
    this.audioCtx = null;
    this.oscillator = null;
    this.lowpassFilter = null;
    this.gainNode = null;
    this.audioEnabled = false;
  }

  /**
   * Pure deterministic projection from read-only Ledger 1 + Salience/PHX state
   * into accessible non-visual & sensory envelopes (works identically in Node & Browser).
   */
  projectTelemetry(snap, salienceOut) {
    const { phxPacket, petalEnergies } = salienceOut;

    // 1. Ternary Spatial Bearing {-1, 0, +1} from dominant petal sector (0..63)
    // Left arc: 36..60 -> -1 | Center arc: 61..63 or 0..3 -> 0 | Right arc: 4..35 -> +1
    const dom = phxPacket.dominantPetal;
    let bearing = 0;
    let bearingLabel = "center";
    if (dom >= 4 && dom <= 35) {
      bearing = 1;
      bearingLabel = "right";
    } else if (dom >= 36 && dom <= 60) {
      bearing = -1;
      bearingLabel = "left";
    }

            // 2. 5-Cell Unicode Braille Radar Bar (buckets 64 petals into 5 sectors)
    const bucketBounds = Array.of(
      Array.of(0, 13),
      Array.of(13, 26),
      Array.of(26, 39),
      Array.of(39, 52),
      Array.of(52, 64)
    );

    
    let brailleBar = "";
    for (let b = 0; b < 5; b++) {
      const [start, end] = bucketBounds[b];
      let sum = 0;
      for (let p = start; p < end; p++) {
        sum += petalEnergies[p];
      }
      const avg = sum / (end - start);
      const level = Math.max(0, Math.min(4, Math.floor((avg / Q16_ONE) * 5)));
      brailleBar += BRAILLE_LEVELS[level];
    }

    // 3. Module 07 Low-Pass Acoustic Frequency (strictly clamped <= 850 Hz)
    // Maps commutator conflict + dominant petal energy into a warm harmonic interval
    const conflictNorm = Math.min(1.0, snap.commutatorConflict / (Q16_ONE * 2));
    const rawFreq = MIN_AUDIO_HZ + conflictNorm * (MAX_AUDIO_HZ - MIN_AUDIO_HZ);
    const safeAudioHz = Math.min(MAX_AUDIO_HZ, Math.max(MIN_AUDIO_HZ, Math.round(rawFreq)));

    // 4. Module 07 Zero-Strobe Luminance Clamp (|L_t - L_{t-1}| <= MAX_LUMA_DELTA)
    const activeRatio = phxPacket.activePetals / 64;
    const targetLuma = 0.14 + activeRatio * 0.45;
    const lumaDelta = targetLuma - this.prevLuma;
    const clampedDelta = Math.max(-MAX_LUMA_DELTA, Math.min(MAX_LUMA_DELTA, lumaDelta));
    const safeLuma = Number((this.prevLuma + clampedDelta).toFixed(4));
    this.prevLuma = safeLuma;

    // 5. Module 08 Slew-Limited Haptic Envelope (|H_t - H_{t-1}| <= MAX_HAPTIC_SLEW)
    const verletNorm = Math.min(1.0, snap.verletKineticEnergy / (Q16_ONE * 2));
    const hapticStep = Math.max(-MAX_HAPTIC_SLEW, Math.min(MAX_HAPTIC_SLEW, verletNorm - this.prevHaptic));
    const safeHaptic = Number(Math.max(0, Math.min(1.0, this.prevHaptic + hapticStep)).toFixed(4));
    this.prevHaptic = safeHaptic;

    // 6. WAI-ARIA Polite Status Narration (zero private metadata)
    const posture = phxPacket.council.boundQ16 > phxPacket.council.driveQ16
      ? "guarded boundary"
      : phxPacket.jIgQ16 >= 0
        ? "focused clarity"
        : "open inquiry";

    const ariaLiveText =
      `Tick ${snap.tick}: ${posture}, bearing ${bearingLabel} (${bearing}), ` +
      `salience ${brailleBar}, tone ${safeAudioHz} Hz` +
      (phxPacket.crisisGuardActive ? ", crisis guard active." : ".");

    return Object.freeze({
      bearing,
      bearingLabel,
      brailleBar,
      safeAudioHz,
      safeLuma,
      safeHaptic,
      ariaLiveText
    });
  }

  // Optional Browser WebAudio Synthesizer with Hardware-Style 850 Hz Biquad Low-Pass Filter
  enableWebAudio() {
    if (typeof window === "undefined" || (!window.AudioContext && !window.webkitAudioContext)) {
      return false;
    }
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new Ctx();
      this.oscillator = this.audioCtx.createOscillator();
      this.lowpassFilter = this.audioCtx.createBiquadFilter();
      this.gainNode = this.audioCtx.createGain();

      this.oscillator.type = "sine";
      this.oscillator.frequency.value = 174;

      // Hard Module 07 low-pass cutoff at 850 Hz
      this.lowpassFilter.type = "lowpass";
      this.lowpassFilter.frequency.value = MAX_AUDIO_HZ;
      this.lowpassFilter.Q.value = 1.2;

      this.gainNode.gain.value = 0.0;

      this.oscillator.connect(this.lowpassFilter);
      this.lowpassFilter.connect(this.gainNode);
      this.gainNode.connect(this.audioCtx.destination);
      this.oscillator.start();
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume();
    }
    this.audioEnabled = true;
    return true;
  }

  disableWebAudio() {
    this.audioEnabled = false;
    if (this.gainNode && this.audioCtx) {
      this.gainNode.gain.setTargetAtTime(0.0, this.audioCtx.currentTime, 0.04);
    }
  }

  // Update live WebAudio frequency and HTML5 <canvas> visualizers in browser
  renderBrowser(canvas, snap, salienceOut, sensoryTelemetry) {
    // 1. Update WebAudio if user opted in
    if (this.audioEnabled && this.audioCtx && this.oscillator && this.gainNode) {
      const now = this.audioCtx.currentTime;
      const clampedHz = Math.min(MAX_AUDIO_HZ, sensoryTelemetry.safeAudioHz);
      this.oscillator.frequency.setTargetAtTime(clampedHz, now, 0.06);
      const targetGain = 0.02 + sensoryTelemetry.safeHaptic * 0.05;
      this.gainNode.gain.setTargetAtTime(targetGain, now, 0.06);
    }

    if (!canvas || typeof canvas.getContext !== "function") return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    // 2. Zero-strobe background fill governed by safeLuma
    const bgVal = Math.round(sensoryTelemetry.safeLuma * 45);
    ctx.fillStyle = `rgb(${bgVal}, ${bgVal + 4}, ${bgVal + 10})`;
    ctx.fillRect(0, 0, w, h);

    // 3. Left Half: M4ND4L0R4 64-Petal Salience Dial
    const cx = Math.floor(w * 0.28);
    const cy = Math.floor(h * 0.5);
    const baseR = Math.min(cx, cy) * 0.34;
    const maxSpike = Math.min(cx, cy) * 0.48;

    for (let p = 0; p < 64; p++) {
      const angle = (p / 64) * Math.PI * 2 - Math.PI / 2;
      const energyNorm = Math.min(1.0, salienceOut.petalEnergies[p] / Q16_ONE);
      const isActive = salienceOut.petalMask[p] === 1;
      const rOuter = baseR + energyNorm * maxSpike;

      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * baseR, cy + Math.sin(angle) * baseR);
      ctx.lineTo(cx + Math.cos(angle) * rOuter, cy + Math.sin(angle) * rOuter);
      ctx.lineWidth = isActive ? 3.5 : 1.5;
      ctx.strokeStyle = isActive
        ? (p === salienceOut.phxPacket.dominantPetal ? "#38bdf8" : "#22d3ee")
        : "#475569";
      ctx.stroke();
    }

    // 4. Center: 14-Bead Verlet Ribbon Chain
    const ribbonX = Math.floor(w * 0.56);
    const ribbonTop = Math.floor(h * 0.2);
    ctx.beginPath();
    for (let i = 0; i < snap.beadX.length; i++) {
      const bx = ribbonX + (snap.beadX[i] / Q16_ONE) * 60;
      const by = ribbonTop + (snap.beadY[i] / Q16_ONE) * 90;
      if (i === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    }
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 2;
    ctx.stroke();

    // 5. Right Side: 8x8 Balanced-Ternary Essence Matrix {-1, 0, +1}
    const gridSize = Math.min(w * 0.28, h * 0.65);
    const cell = Math.floor(gridSize / 8);
    const gx0 = Math.floor(w * 0.68);
    const gy0 = Math.floor((h - cell * 8) / 2);

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const trit = salienceOut.essenceMatrix[row * 8 + col];
        ctx.fillStyle = trit === 1
          ? "#06b6d4"   // +1 cyan
          : trit === -1
            ? "#d97706" // -1 amber
            : "#1e293b"; //  0 slate
        ctx.fillRect(gx0 + col * cell + 1, gy0 + row * cell + 1, cell - 2, cell - 2);
      }
    }
  }
}

