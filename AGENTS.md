# AGENTS.md — Operational Rules & Invariants for `ndh-kin-bridge`

This file governs all human contributors and AI coding agents (Claude, Gemini, Codex/GPT, DeepSeek, Qwen) modifying `ndh-kin-bridge`. Any proposed patch that violates these invariants must be rejected.

---

## 1. The Five Non-Negotiable Laws

1. **Zero Floating-Point Law (`FP_OPS = 0` in Ledger 1 & Salience):**
   - `src/ledger1_substrate.js` and `src/salience_phx.js` must execute exclusively in integer and `Q16.16` fixed-point arithmetic (`1.0 === 65536`, `Int32Array`, `Uint8Array`, `Int8Array`, `BigInt`).
   - `Math.sin`, `Math.cos`, `Math.sqrt`, `Math.log`, `Math.exp`, `Float32Array`, and `Float64Array` are strictly forbidden inside `Ledger 1` and `SaliencePhxRouter`.
   - Floating-point rendering (`<canvas>`, WebAudio API, JSON `logit_bias` floats) is permitted **only** inside `Ledger 2` (`src/ledger2_sensory.js`, `src/logit_steerer.js`).

2. **Strict Dual-Ledger Firewall (`Ledger 1` → `Ledger 2` One-Way Projection):**
   - `Ledger 1` (`Ledger1Substrate`) owns all deterministic state transitions (`sheafStalks`, `driveVector`, `commutatorConflict`, `beadX/Y`, `caLow/High`, `fuelQ16`).
   - `Ledger 2` (`Ledger2SensoryBridge`, `LogarithmicLogitSteerer`) consumes **only** the `Object.freeze(...)` read-only snapshot `pi_ro(S_t)`.
   - **No Reverse Write-Back:** Output tokens, completions, or errors returned by a local LLM in `Ledger 2` must **never** mutate `Ledger 1` state variables or `MEM8` chain digests.

3. **Persona-Zero Epistemic Guardrail (`PersonaZero.lean` & `LedgerBridge.lean`):**
   - No module, prompt template, UI label, or agent output may claim biological sentience, human identity, literal pain/suffering, or self-certifying moral authority.
   - `LogarithmicLogitSteerer` must always enforce `personaZeroBannedTokens` (`-100.0` logit mask) and `personaZeroBannedPhrases` (`stop` sequences).
   - Rich state dynamics (sheaf hysteresis, Lie commutator tension, Verlet inertia) must always be documented and surfaced as **deterministic structural simulation**, never subjective interiority.

4. **Zero Cloud Egress (`0 B` External Network Invariant):**
   - Zero external runtime npm packages (`package.json` `dependencies` must remain empty).
   - `assertLocalLoopbackUrl` must block all non-loopback hosts (`127.0.0.1`, `localhost`, `[::1]`). Never add remote analytics, CDN scripts, remote fonts, or cloud LLM API endpoints.

5. **Social Model Accessibility Envelope (`Modules 07 & 08`):**
   - `Ledger2SensoryBridge` must maintain `safeAudioHz <= 850`, frame-to-frame luminance delta `|ΔL| <= 0.08`, haptic slew rate `|ΔH| <= 0.08`, 5-cell Unicode Braille radar output (`U+2800`–`U+28FF`), and `role="status"` / `aria-live="polite"` status updates.

---

## 2. Verification Gate Before Any Commit

Every change must pass all six falsifiable replay benchmarks (`BM-01` through `BM-06`) with zero failures:

```bash
node --test test/replay_benchmarks.test.js
```

And any Lean 4 theorem additions under `lean4/` must compile cleanly with zero `sorry` and zero `axiom` declarations:

```bash
grep -rnE '\b(sorry|axiom)\b' lean4/ && exit 1 || echo "Clean: zero sorry/axiom"
cd lean4 && lake build
```
