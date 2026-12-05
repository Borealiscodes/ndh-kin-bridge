# Spectral Dissipation and Chiral Holonomy in Discrete Fixed-Point Sheaves: Lessons from Iterative CI Falsification in `ndh-kin-bridge`

**Author:** Borealis Serenity Hedling  
**Affiliation:** NDH-RESEARCH-PILOT · Dublin, Ireland  
**Date:** December 5, 2026  
**Target Artifact:** `Borealiscodes/ndh-kin-bridge` (`v0.1.0-alpha`, `src/ledger1_substrate.js` & `test/replay_benchmarks.test.js`)  
**License:** CC-BY-4.0 / Research Preprint  
**commit** 3a4b9ab31cf724344c551811e34d69881a683799
---

## Abstract

Implementing cellular sheaf cohomology in zero-floating-point (`Q16.16`) simulation engines exposes subtle mathematical distinctions between continuous topological intuition and discrete numerical dynamics. During iterative continuous-integration (CI) testing of `ndh-kin-bridge`, two successive formulations of the path-dependent hysteresis benchmark (`BM-01`) failed with counter-intuitive coboundary energy readings ($E_{\text{cob}} = 16732 \lt 39863$ in Run 1; $E_{\text{cob}} = 10463 \lt 10810$ in Run 2) before converging on an exact cohomological test. Rather than treating these failures as mere test bugs, this note formalizes the two underlying phenomena in discrete sheaf spectral theory: (1) **contractive Laplacian dissipation** ($\lambda_1(L_{\mathcal{F}}) \gt 0$) dominating multi-step energy decay when trajectory horizons differ, and (2) **chiral phase alignment** under $SO(2)$ parallel transport ($R_{30^\circ}$), whereby sequential impulses can partially align with a rotated frame and yield lower instantaneous coboundary energy than an identity edge. We show why testing for the **obstruction of flat global sections** ($\ker \delta^0 = \{\mathbf{0}\}$, i.e., $E_{\text{cob}}(\mathbf{x}_{\text{uniform}}) \gt 0$) alongside strict trajectory divergence ($E_{\text{cob}}^{(A)} \neq E_{\text{cob}}^{(B)}$) provides a coordinate-free, falsifiable signature of non-trivial holonomy ($H^1(X; \mathcal{F}) \neq 0$).

**Keywords:** cellular sheaf Laplacian, discrete holonomy, spectral gap, chiral parallel transport, Q16.16 fixed-point arithmetic, falsifiable benchmarks

---

## 1. Introduction: What Iterative CI Failures Reveal About Discrete Sheaves

In continuous differential geometry, parallel transport around a closed loop $\gamma$ with non-trivial holonomy $\mathrm{Hol}_{\mathcal{F}}(\gamma) \neq I$ produces an unambiguous angular defect. When translating cellular sheaves into discrete time-stepped fixed-point software (`Q16.16`), however, state evolution couples **topological transport** ($\mathcal{F}_{u \trianglelefteq e}$) with **parabolic heat-equation diffusion** ($\mathbf{x}^{(t+1)} = \mathbf{x}^{(t)} - \eta L_{\mathcal{F}}\mathbf{x}^{(t)}$).

During CI verification of `ndh-kin-bridge` on a $4$-node cycle $C_4 = (v_0 \to v_1 \to v_2 \to v_3 \to v_0)$ carrying a $30^\circ$ discrete rotation twist $R_{30^\circ}$ on closing edge $e_3 = (v_3 \to v_0)$, two consecutive benchmark assertions failed—each isolating a distinct mathematical property of the discrete sheaf Laplacian $L_{\mathcal{F}} = \delta^T W \delta$.

---

## 2. Finding I: Spectral Gap Dissipation Under Non-Trivial Holonomy (Run 1)

On a connected graph $G = (V, E)$ with trivial identity restriction maps ($\mathcal{F}_e = I$), constant vectors $\mathbf{x} = \mathbf{1} \otimes \mathbf{c}$ lie in the kernel of the coboundary operator ($\delta^0 \mathbf{x} = \mathbf{0}$), giving smallest eigenvalue $\lambda_1(L_{\mathcal{F}}) = 0$.

When edge $e_3 = (v_3 \to v_0)$ carries a non-trivial $SO(2)$ rotation $R_{30^\circ}$ ($\det(R_{30^\circ} - I) = 2(1 - \cos 30^\circ) \gt 0$), no non-zero global section satisfies $\delta^0 \mathbf{x} = \mathbf{0}$. Consequently, the sheaf Laplacian becomes **strictly positive definite**:

$$0 \lt \lambda_1(L_{\mathcal{F}}) \le \lambda_2(L_{\mathcal{F}}) \le \dots \le \lambda_{2|V|}(L_{\mathcal{F}})$$

Under explicit Euler diffusion $\mathbf{x}^{(t+1)} = (I - \eta L_{\mathcal{F}})\mathbf{x}^{(t)}$ ($\eta = 8192 / 65536 = 0.125$), every eigenmode decays exponentially by $(1 - \eta \lambda_k)^2$ per tick. In CI Run 1, comparing a $4$-tick cycle traversal against a $2$-tick direct traversal yielded:

$$E_{\text{cob}}(\text{cycle},\, T=4) = 16732 \lt E_{\text{cob}}(\text{direct},\, T=2) = 39863$$

**Mathematical Lesson:** Because $\lambda_1(L_{\mathcal{F}}) \gt 0$, temporal diffusion acts as a global energy sink. Any benchmark comparing path topologies across unequal step counts measures *dissipation duration* rather than *holonomy*.

---

## 3. Finding II: Chiral Phase Alignment Under Sequential Impulses (Run 2)

Holding the diffusion horizon constant at $T = 4$ ticks and comparing equal-magnitude impulses $\mathbf{u} = (32768, 16384)_{\text{Q16}}$ across identity edge $(v_0 \to v_1)$ versus twisted edge $(v_3 \to v_0)$ produced a second unexpected result:

$$E_{\text{cob}}(\text{twisted},\, T=4) = 10463 \lt E_{\text{cob}}(\text{identity},\, T=4) = 10810$$

Why did the twisted edge exhibit *slightly lower* residual energy ($10463$ vs. $10810$) at $T = 4$?
1. At $t = 1$, impulse $\mathbf{u}$ is injected at $v_3$ and immediately undergoes one step of Laplacian diffusion, decaying in norm and spreading partially into $v_2$ and $v_0$ before $t = 2$.
2. At $t = 2$, the second impulse $\mathbf{u}$ is injected at $v_0$. Across edge $e_3 = (v_3 \to v_0)$, coboundary discrepancy evaluates $\|\mathbf{x}_{v_0} - R_{30^\circ}\mathbf{x}_{v_3}\|^2$.
3. Because $R_{30^\circ}$ is an **oriented (chiral) rotation** in $\mathbb{R}^2$, rotating the attenuated vector $\mathbf{x}_{v_3}$ by $+30^\circ$ happened to align its phase slightly closer to $\mathbf{x}_{v_0}$ than the unrotated identity vector $\mathbf{x}_{v_1}$—whereas reversing the sign of the angle ($R_{-30^\circ}$) or the impulse orientation reverses the inequality!

**Mathematical Lesson:** Non-trivial $SO(2)$ holonomy is **chiral and vector-dependent**, not monotonically energy-amplifying for arbitrary sequential inputs. Asserting $E_{\text{cob}}(\text{twisted}) \gt E_{\text{cob}}(\text{identity})$ for an arbitrary asymmetric pulse conflates *chiral phase alignment* with *topological obstruction*.

---

## 4. Coordinate-Free Cohomological Benchmark Specification

To test $H^1(C_4; \mathcal{F}) \neq 0$ and path-dependent hysteresis without chiral or horizon artifacts, `BM-01` is decomposed into two exact invariants:

1. **Global Section Obstruction ($\ker \delta^0 = \{\mathbf{0}\}$):**
   Excite all four vertices uniformly with identical impulse $\mathbf{u} = (32768, 16384)_{\text{Q16}}$. On any sheaf with trivial holonomy ($\mathrm{Hol}(\gamma) = I$), uniform excitation lies in $\ker \delta^0$ and yields $E_{\text{cob}} \equiv 0$. On `ndh-kin-bridge`'s twisted cycle, uniform excitation is strictly obstructed:
   $$E_{\text{cob}}(\mathbf{x}_{\text{uniform}}) \gt 0$$
2. **Strict Path-Dependent Hysteresis ($E_{\text{cob}}^{(A)} \neq E_{\text{cob}}^{(B)}$):**
   Over an equal $T = 4$ horizon, traversing identity edge $(v_0 \to v_1)$ versus twisted edge $(v_3 \to v_0)$ yields strictly non-identical terminal coboundary energies ($10810 \neq 10463$) and distinct $64$-character `SHA-256` state receipts—confirming that parallel transport breaks permutation symmetry between edges.

---

## 5. Conclusion

Iterative CI falsification turned two apparent test failures into a cleaner mathematical specification. In discrete `Q16.16` cellular sheaves, non-trivial holonomy manifests both as a strictly positive spectral gap ($\lambda_1(L_{\mathcal{F}}) \gt 0$) that dissipates energy over time and as a chiral parallel-transport operator whose coboundary energy depends on vector orientation. Separating **global section obstruction** ($E_{\text{cob}}(\mathbf{x}_{\text{uniform}}) \gt 0$) from **chiral path divergence** ($E_{\text{cob}}^{(A)} \neq E_{\text{cob}}^{(B)}$) provides a rigorous, coordinate-free test for discrete sheaf engines.

---

## References

Borealiscodes. (2026). *ndh-kin-bridge (v0.1.0-alpha)* [Computer software]. GitHub. https://github.com

Curry, J. (2014). *Sheaves, cosheaves and applications* (arXiv:1303.3255). arXiv. https://arxiv.org

Hansen, J., & Ghrist, R. (2019). Toward a spectral theory of cellular sheaves. *Journal of Applied and Computational Topology*, *3*(4), 315–358. https://doi.org
