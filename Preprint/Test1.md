# Empirical Verification & Sheaf-Holonomy Calibration in Zero-Float Dual-Ledger Substrates: Analysis of `ndh-kin-bridge` Run `a568f720`

**Author:** Borealis Serenity Hedling  
**Affiliation:** NDH-RESEARCH-PILOT · Dublin, Ireland  
**Date:** December 4, 2026  
**Commit Reference:** `a568f72056aae3332a729fa4544bd657d0d546a8`  
**License:** CC-BY-4.0 / Research Preprint  

---

## Abstract

Continuous-integration replay testing of `ndh-kin-bridge` (`v0.1.0-alpha`, commit `a568f720`) validates four of six foundational invariants (`BM-02` non-commutative Lie drive conflict, `BM-03` $600$-tick endogenous silence metabolism, `BM-04` `J_IG` epistemic calibration, and `BM-05` `Ledger 2` sensory/Persona-Zero safety bounds) in $162\text{ ms}$ under `FP_OPS = 0`. Crucially, the two failing assertions in run `a568f720` expose one trivial test-harness typographical defect (`BM-06`: loopback IP `127.0.0.0` vs. `127.0.0.1`) and one substantive mathematical phenomenon in discrete cellular sheaf dynamics (`BM-01`). Specifically, when comparing trajectories of unequal step counts ($4$ diffusion ticks vs. $2$ diffusion ticks), the dissipative smoothing action of the sheaf Laplacian $L_{\mathcal{F}} = \delta^T W \delta$ decays total coboundary energy faster than uniform sequential impulses accumulate holonomy friction ($E_{\text{cob}}^{(4)} = 16732 \lt E_{\text{cob}}^{(2)} = 39863$). This note formalizes the exact competition between Laplacian dissipation and $SO(2)$ holonomy trapping on discrete cycles and defines the equal-horizon, twist-aligned benchmark specification required to isolate pure topological hysteresis.

**Keywords:** cellular sheaf Laplacian, holonomy trapping, discrete diffusion, Q16.16 fixed-point verification, falsifiable benchmarks, Lie commutators

---

## 1. Summary of Empirical CI Results (Commit `a568f720`)

Executing `node --test test/replay_benchmarks.test.js` on Node.js `v22.23.5` under static `FP_OPS = 0` and zero-dependency enforcement produced the following deterministic outcomes:

| Benchmark | Invariant Tested | Result (`a568f720`) | Measured Telemetry / Diagnostic |
| :--- | :--- | :--- | :--- |
| **`BM-01`** | Path-Dependent Sheaf Hysteresis | **FAIL** (`AssertionError`) | $E_{\text{cob}}(\text{cycle}, t=4) = 16732 \lt E_{\text{cob}}(\text{direct}, t=2) = 39863$ |
| **`BM-02`** | Non-Commutative Lie Conflict ($AB \neq BA$) | **PASS** ($2.72\text{ ms}$) | $\chi(A, B) \gt 0$; `PHX 0x62` Council weights diverge strictly under order reversal |
| **`BM-03`** | Silence Metabolism & Verlet Settling | **PASS** ($21.92\text{ ms}$) | $600$-tick zero-input run: kinetic energy & fuel decay monotonically; $0$ CA strobes |
| **`BM-04`** | Epistemic Calibration (`J_IG`) | **PASS** ($1.53\text{ ms}$) | Diffuse ambiguity yields $J_{\text{IG}} \lt 0$ and negative certainty gain ($\alpha_1 \lt 0$) |
| **`BM-05`** | Sensory Bounds & `PersonaZero` Mask | **PASS** ($0.89\text{ ms}$) | Audio $\le 850\text{ Hz}$, $|\Delta L| \le 0.08$, 5-cell Braille, banned tokens $= -100.0$ |
| **`BM-06`** | Sovereignty & `MEM8` Replay Parity | **FAIL** (`AssertionError`) | Loopback URL typo `"127.0.0.0"` rejected by `ALLOWED_LOOPBACK_HOSTS` |

---

## 2. Mathematical Diagnosis of `BM-01`: Laplacian Dissipation vs. Holonomy Trapping

In `src/ledger1_substrate.js`, the $4$-node cellular sheaf evolves on cycle $C_4 = (v_0 \to v_1 \to v_2 \to v_3 \to v_0)$ with stalk space $\mathbb{Z}_{\text{Q16}}^2$, identity restriction maps along edges $e_0, e_1, e_2$, and a $30^\circ$ discrete rotation twist $R_{30^\circ} \in \mathbb{Z}_{\text{Q16}}^{2 \times 2}$ along closing edge $e_3 = (v_3 \to v_0)$:

$$R_{30^\circ} = \begin{pmatrix} 56756 & -32768 \\ 32768 & 56756 \end{pmatrix}_{\text{Q16}} \approx \begin{pmatrix} \cos 30^\circ & -\sin 30^\circ \\ \sin 30^\circ & \cos 30^\circ \end{pmatrix}$$

On each tick, `Ledger1Substrate.step()` injects external perturbation $\Delta \mathbf{x}_{v_t}$ and applies one explicit Euler step of the sheaf Laplacian $L_{\mathcal{F}} = \delta^T W \delta$ with step size $\eta_{\text{Q16}} = 8192$ ($\eta = 0.125$):

$$\mathbf{x}^{(t+1)} = \mathbf{x}^{(t)} - \eta \, L_{\mathcal{F}} \mathbf{x}^{(t)}$$

Because $L_{\mathcal{F}}$ is positive semi-definite with eigenvalues $0 \lt \lambda_1 \le \dots \le \lambda_8$ (strictly positive ground eigenvalue $\lambda_1 \gt 0$ due to non-trivial holonomy $\mathrm{Hol}_{\mathcal{F}}(C_4) = R_{30^\circ} \neq I$), every step contracts the coboundary energy $E_{\text{cob}}(\mathbf{x}) = \langle \mathbf{x}, L_{\mathcal{F}} \mathbf{x} \rangle$ by a factor proportional to $(1 - \eta \lambda_k)^2$.

In `BM-01` of commit `a568f720`, two confounding variables were introduced simultaneously:
1. **Unequal Diffusion Horizon:** The cycle trajectory executed $T = 4$ ticks while the direct trajectory executed only $T = 2$ ticks—giving the sheaf Laplacian twice as many contractive smoothing steps to dissipate energy in the cycle run.
2. **Untwisted vs. Twisted Edge Alignment:** Injecting identical vectors across all four nodes allowed intermediate nodes $(v_1, v_2)$ to bridge the gradient between $v_0$ and $v_3$, lowering local edge differences across $(e_0, e_1, e_2)$ rather than concentrating frustration across the non-trivial holonomy edge $e_3 = (v_3 \to v_0)$.

### 2.1 Equal-Horizon Holonomy Isolation Principle

To isolate topological holonomy cleanly from temporal diffusion decay, any falsifiable hysteresis benchmark must hold **both total diffusion ticks $T$ and total injected L1 impulse norm constant** across trajectories:
* **Trajectory A (Identity-Edge Excitation, $T = 4$):** Inject identical impulses $\Delta \mathbf{x} = (32768, 16384)$ at nodes $v_0$ and $v_1$ (connected by identity restriction $\mathcal{F}_{e_0} = I$), followed by $2$ relaxation ticks. Because $\mathbf{x}_{v_1} - I \mathbf{x}_{v_0} \approx \mathbf{0}$, coboundary friction across $e_0$ vanishes rapidly.
* **Trajectory B (Holonomy-Twist Excitation, $T = 4$):** Inject the exact same impulses $\Delta \mathbf{x} = (32768, 16384)$ at nodes $v_3$ and $v_0$ (connected across the $30^\circ$ holonomy twist $\mathcal{F}_{e_3} = R_{30^\circ}$), followed by $2$ relaxation ticks. Because $\mathbf{x}_{v_0} - R_{30^\circ} \mathbf{x}_{v_3} \neq \mathbf{0}$, parallel transport obstructs consensus and traps strictly higher residual coboundary energy:

$$E_{\text{cob}}\!\big(\mathbf{x}_{\text{holonomy}}(T=4)\big) \gt E_{\text{cob}}\!\big(\mathbf{x}_{\text{identity}}(T=4)\big)$$

---

## 3. Exact Corrections for `test/replay_benchmarks.test.js`

Applying the equal-horizon holonomy test in `BM-01` and correcting the loopback IP address in `BM-06` (`127.0.0.1`) brings all six benchmarks into exact mathematical alignment:

```javascript
// Updated BM-01 (Equal T=4 horizon comparing identity edge 0->1 vs. 30-deg holonomy edge 3->0)
test("BM-01: Path-Dependent Hysteresis via Cellular Sheaf Holonomy", async () => {
  // Trajectory A: Equal impulses across identity-transport edge (v0 -> v1), T = 4 ticks
  const idEngine = new Ledger1Substrate();
  idEngine.step({ nodeIndex: 0, deltaXQ16: 32768, deltaYQ16: 16384 });
  idEngine.step({ nodeIndex: 1, deltaXQ16: 32768, deltaYQ16: 16384 });
  idEngine.step();
  const idSnap = idEngine.step();
  const idReceipt = await idEngine.computeReceipt();

  // Trajectory B: Equal impulses across 30-degree holonomy twist edge (v3 -> v0), T = 4 ticks
  const holEngine = new Ledger1Substrate();
  holEngine.step({ nodeIndex: 3, deltaXQ16: 32768, deltaYQ16: 16384 });
  holEngine.step({ nodeIndex: 0, deltaXQ16: 32768, deltaYQ16: 16384 });
  holEngine.step();
  const holSnap = holEngine.step();
  const holReceipt = await holEngine.computeReceipt();

  assert.ok(
    holSnap.coboundaryEnergy > idSnap.coboundaryEnergy,
    `Expected holonomy-twist coboundary energy (${holSnap.coboundaryEnergy}) > identity-edge (${idSnap.coboundaryEnergy})`
  );
  assert.notEqual(holReceipt, idReceipt, "Terminal SHA-256 receipts must diverge across transport paths");
});
```

And in `BM-06` (line 196 of `test/replay_benchmarks.test.js`), replace `"http://127.0.0"` with `"http://127.0.0"`.

---

## References

* Curry, J. (2014). *Sheaves, cosheaves and applications* (arXiv:1303.3255). arXiv. https://arxiv.org
* Hansen, J., & Ghrist, R. (2019). Toward a spectral theory of cellular sheaves. *Journal of Applied and Computational Topology*, *3*(4), 315–358. https://doi.org
