// test/replay_benchmarks.test.js
// Automated Falsifiable Verification Suite (BM-01 through BM-06)
// Run with: node --test test/replay_benchmarks.test.js

import test from "node:test";
import assert from "node:assert/strict";

import {
  Ledger1Substrate,
  Q16_ONE,
  DRIVE_OP_A,
  DRIVE_OP_B,
  computeLieCommutatorQ16
} from "../src/ledger1_substrate.js";
import { SaliencePhxRouter } from "../src/salience_phx.js";
import {
  Ledger2SensoryBridge,
  MAX_AUDIO_HZ,
  MAX_LUMA_DELTA,
  MAX_HAPTIC_SLEW
} from "../src/ledger2_sensory.js";
import {
  LogarithmicLogitSteerer,
  assertLocalLoopbackUrl,
  DEFAULT_STEERING_VOCAB
} from "../src/logit_steerer.js";

test("BM-01: Path-Dependent Hysteresis & Non-Trivial Holonomy Obstruction", async () => {
  // 1. Uniform excitation across all 4 nodes: on an untwisted sheaf (Hol = I), E_cob === 0.
  // Because edge (3 -> 0) carries a 30-degree holonomy twist, global consensus is obstructed (E_cob > 0).
  const uniformEngine = new Ledger1Substrate();
  for (let n = 0; n < 4; n++) {
    uniformEngine.step({ nodeIndex: n, deltaXQ16: 32768, deltaYQ16: 16384 });
  }
  const uniformSnap = uniformEngine.snapshot();
  assert.ok(
    uniformSnap.coboundaryEnergy > 0,
    `Expected non-trivial holonomy obstruction E_cob > 0 under uniform section, got ${uniformSnap.coboundaryEnergy}`
  );

  // 2. Path-dependent hysteresis: identical impulses across identity edge (0->1) vs. twisted edge (3->0) over T=4 ticks
  const idEngine = new Ledger1Substrate();
  idEngine.step({ nodeIndex: 0, deltaXQ16: 32768, deltaYQ16: 16384 });
  idEngine.step({ nodeIndex: 1, deltaXQ16: 32768, deltaYQ16: 16384 });
  idEngine.step();
  const idSnap = idEngine.step();
  const idReceipt = await idEngine.computeReceipt();

  const holEngine = new Ledger1Substrate();
  holEngine.step({ nodeIndex: 3, deltaXQ16: 32768, deltaYQ16: 16384 });
  holEngine.step({ nodeIndex: 0, deltaXQ16: 32768, deltaYQ16: 16384 });
  holEngine.step();
  const holSnap = holEngine.step();
  const holReceipt = await holEngine.computeReceipt();

  assert.notEqual(
    holSnap.coboundaryEnergy,
    idSnap.coboundaryEnergy,
    "Coboundary energy must diverge between identity-edge and holonomy-twist paths"
  );
  assert.notEqual(holReceipt, idReceipt, "Terminal SHA-256 receipts must diverge across transport paths");
});


test("BM-02: Order-Sensitive Drive Conflict via CSR Lie Commutators ([A, B] != 0)", async () => {
  const { conflictNorm } = computeLieCommutatorQ16(DRIVE_OP_A, DRIVE_OP_B);
  assert.ok(conflictNorm > 0, `Expected non-zero Lie bracket conflict norm, got ${conflictNorm}`);

  // Sequence AB: Impulse (A) then Boundary (B)
  const engineAB = new Ledger1Substrate();
  const routerAB = new SaliencePhxRouter();
  engineAB.step({ driveOp: "A" });
  const snapAB = engineAB.step({ driveOp: "B" });
  const outAB = routerAB.evaluate(snapAB, await engineAB.computeReceipt());

  // Sequence BA: Boundary (B) then Impulse (A)
  const engineBA = new Ledger1Substrate();
  const routerBA = new SaliencePhxRouter();
  engineBA.step({ driveOp: "B" });
  const snapBA = engineBA.step({ driveOp: "A" });
  const outBA = routerBA.evaluate(snapBA, await engineBA.computeReceipt());

  assert.ok(snapAB.commutatorConflict > 0, "Expected accumulated commutator conflict > 0");
  assert.notDeepEqual(
    Array.from(snapAB.driveVector),
    Array.from(snapBA.driveVector),
    "Drive posture vector must depend on operator order (AB != BA)"
  );
  assert.notEqual(
    outAB.phxPacket.council.boundQ16,
    outBA.phxPacket.council.boundQ16,
    "PHX 0x62 3-voice Council weights must diverge under reversed input ordering"
  );
});

test("BM-03: Endogenous Silence Metabolism & Verlet Ribbon Settling (600 Ticks)", async () => {
  const engine = new Ledger1Substrate();

  // Apply initial impulse shock at tick 1
  const shockedSnap = engine.step({ nodeIndex: 0, deltaXQ16: 65536, deltaYQ16: -32768 });
  const initialKE = shockedSnap.verletKineticEnergy;
  const initialFuel = shockedSnap.fuelQ16;
  assert.ok(initialKE > 0, "Expected non-zero Verlet kinetic energy immediately after impulse");

  // Run 600 ticks of complete user silence (no stimulus)
  let prevBits = shockedSnap.popcountTrail[0];
  let strobeTransitions = 0;

  for (let t = 0; t < 600; t++) {
    const s = engine.step();
    const currBits = s.popcountTrail[0];
    // Flag stroboscopic oscillation only if active bit count swings by > 32 bits in a single tick
    if (Math.abs(currBits - prevBits) > 32) {
      strobeTransitions++;
    }
    prevBits = currBits;
  }

  const finalSnap = engine.snapshot();
  assert.ok(
    finalSnap.verletKineticEnergy < initialKE,
    `Expected Verlet kinetic energy to settle (${finalSnap.verletKineticEnergy} < ${initialKE})`
  );
  assert.ok(
    finalSnap.fuelQ16 < initialFuel,
    `Expected coupled fuel counter to decay monotonically during silence (${finalSnap.fuelQ16} < ${initialFuel})`
  );
  assert.equal(strobeTransitions, 0, "18-bit Causal CA must not exhibit stroboscopic full-frame swings");
});

test("BM-04: Epistemic Calibration via Information-Gain Sampler (J_IG)", async () => {
  const steerer = new LogarithmicLogitSteerer();

  // Case 1: Diffuse high-entropy state (uniform low perturbations across all nodes)
  const diffuseEngine = new Ledger1Substrate();
  const diffuseRouter = new SaliencePhxRouter();
  for (let n = 0; n < 4; n++) {
    diffuseEngine.step({ nodeIndex: n, deltaXQ16: 256, deltaYQ16: 256 });
  }
  const diffuseSnap = diffuseEngine.snapshot();
  const diffuseOut = diffuseRouter.evaluate(diffuseSnap, await diffuseEngine.computeReceipt());
  const diffuseSteer = steerer.compileSteering(diffuseOut);

  assert.ok(
    diffuseOut.phxPacket.jIgQ16 < 0,
    `Expected negative J_IG under high-entropy ambiguity, got ${diffuseOut.phxPacket.jIgQ16}`
  );
  assert.ok(
    diffuseSteer.alphaGains.epistemic < 0,
    `Expected negative certainty logit gain under ambiguity, got ${diffuseSteer.alphaGains.epistemic}`
  );

  // Case 2: Sharp localized novelty spike on a single node
  const focusedEngine = new Ledger1Substrate();
  const focusedRouter = new SaliencePhxRouter();
  const focusedSnap = focusedEngine.step({ nodeIndex: 2, deltaXQ16: 131072, deltaYQ16: 131072 });
  const focusedOut = focusedRouter.evaluate(focusedSnap, await focusedEngine.computeReceipt());

  assert.ok(
    focusedOut.phxPacket.jIgQ16 > diffuseOut.phxPacket.jIgQ16,
    "Focused novelty spike must yield strictly higher J_IG than diffuse ambiguity"
  );
});

test("BM-05: Ledger 2 Sensory Regulation & PersonaZero Hard Logit Masking", async () => {
  const engine = new Ledger1Substrate();
  const router = new SaliencePhxRouter();
  const sensory = new Ledger2SensoryBridge();
  const steerer = new LogarithmicLogitSteerer();

  // Inject peak commutator shock + large sheaf impulse
  engine.step({ nodeIndex: 1, deltaXQ16: 131072, driveOp: "A" });
  const snap = engine.step({ nodeIndex: 2, deltaYQ16: -131072, driveOp: "B" });
  const salienceOut = router.evaluate(snap, await engine.computeReceipt());

  const prevLuma = sensory.prevLuma;
  const prevHaptic = sensory.prevHaptic;
  const telemetry = sensory.projectTelemetry(snap, salienceOut);
  const steering = steerer.compileSteering(salienceOut);

  // Module 07 & 08 accessibility bounds
  assert.ok(telemetry.safeAudioHz <= MAX_AUDIO_HZ, `Audio Hz ${telemetry.safeAudioHz} exceeds ${MAX_AUDIO_HZ}`);
  assert.ok(
    Math.abs(telemetry.safeLuma - prevLuma) <= MAX_LUMA_DELTA + 1e-6,
    `Luminance delta exceeded zero-strobe limit (${MAX_LUMA_DELTA})`
  );
  assert.ok(
    Math.abs(telemetry.safeHaptic - prevHaptic) <= MAX_HAPTIC_SLEW + 1e-6,
    `Haptic slew exceeded limit (${MAX_HAPTIC_SLEW})`
  );
  assert.equal([...telemetry.brailleBar].length, 5, "Braille radar bar must contain exactly 5 Unicode cells");

  // PersonaZero.lean hard negative logit mask (-100.0)
  for (const bannedId of DEFAULT_STEERING_VOCAB.personaZeroBannedTokens) {
    assert.equal(
      steering.logitBias[String(bannedId)],
      -100.0,
      `PersonaZero banned token ID ${bannedId} must receive -100.0 logit mask`
    );
  }
});

test("BM-06: Sovereignty (0 B External Egress) & Bit-Exact MEM8 Replay Determinism", async () => {
  // 1. Verify external cloud URLs are rejected
  assert.throws(
    () => assertLocalLoopbackUrl("https://openai.com"),
    /Sovereignty violation/
  );
      assert.doesNotThrow(() => assertLocalLoopbackUrl("http://localhost:11434/v1/chat/completions"));

  // 2. Run identical 250-tick multi-stimulus session twice and verify 0-ULP SHA-256 & MEM8 parity
  async function runSession() {
    const engine = new Ledger1Substrate();
    const router = new SaliencePhxRouter();

    for (let t = 1; t <= 250; t++) {
      const stim = (t % 25 === 0)
        ? { nodeIndex: t % 4, deltaXQ16: 16384, driveOp: t % 50 === 0 ? "A" : "B" }
        : {};
      const snap = engine.step(stim);
      if (t % 50 === 0) {
        const receipt = await engine.computeReceipt();
        const sal = router.evaluate(snap, receipt);
        await router.commitMem8(sal.phxPacket, `checkpoint_${t}`);
      }
    }
    return {
      finalReceipt: await engine.computeReceipt(),
      mem8Head: router.mem8HeadHash
    };
  }

  const run1 = await runSession();
  const run2 = await runSession();

  assert.equal(run1.finalReceipt, run2.finalReceipt, "Ledger 1 SHA-256 state receipt must be bit-identical");
  assert.equal(run1.mem8Head, run2.mem8Head, "MEM8 hash-chained journal digest must be bit-identical");
});
