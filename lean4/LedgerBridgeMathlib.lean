-- lean4/LedgerBridgeMathlib.lean
-- Machine-Checked Formal Verification for ndh-kin-bridge (Lean 4 v4.14.0 + Mathlib)
-- Zero sorry / Zero axiom invariant enforced by CI.

import Mathlib.Data.Matrix.Basic
import Mathlib.Data.Rat.Lemmas
import Mathlib.Algebra.Group.Pi.Basic
import Mathlib.GroupTheory.Perm.Fin
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Abel
import Mathlib.Tactic.FinCases

namespace NdhKinBridge

/-! ## 1. Q16.16 Signed 32-Bit Saturation Safety -/

def Q16_ONE : ℤ := 65536
def Q16_MIN : ℤ := -2147483648
def Q16_MAX : ℤ := 2147483647

def sat32 (x : ℤ) : ℤ :=
  max Q16_MIN (min Q16_MAX x)

theorem sat32_bounds (x : ℤ) : Q16_MIN ≤ sat32 x ∧ sat32 x ≤ Q16_MAX := by
  unfold sat32 Q16_MIN Q16_MAX
  constructor
  · exact le_max_left _ _
  · apply max_le
    · norm_num
    · exact min_le_left _ _

theorem sat32_idempotent (x : ℤ) : sat32 (sat32 x) = sat32 x := by
  unfold sat32 Q16_MIN Q16_MAX
  omega

/-! ## 2. Exact Matrix Lie Commutator Algebra on Fin 3 × Fin 3 over ℤ -/

abbrev DriveMat := Matrix (Fin 3) (Fin 3) ℤ

def lieBracket (A B : DriveMat) : DriveMat :=
  A * B - B * A

theorem lieBracket_self (A : DriveMat) : lieBracket A A = 0 := by
  unfold lieBracket
  exact sub_self (A * A)

theorem lieBracket_antisymm (A B : DriveMat) : lieBracket A B = -lieBracket B A := by
  unfold lieBracket
  rw [neg_sub]

theorem lieBracket_jacobi (A B C : DriveMat) :
    lieBracket A (lieBracket B C) +
    lieBracket B (lieBracket C A) +
    lieBracket C (lieBracket A B) = 0 := by
  unfold lieBracket
  simp only [Matrix.mul_sub, Matrix.sub_mul, Matrix.mul_assoc]
  abel

/-! ## 3. M4ND4L0R4 3-Voice Council Exact Partition of Unity -/

structure CouncilWeights where
  wDrive : ℤ
  wBound : ℤ
  wSynth : ℤ

def computeCouncil (rawDrive rawBound rawSynth : ℤ) : CouncilWeights :=
  let d := max 1024 rawDrive
  let b := max 1024 rawBound
  let s := max 1024 rawSynth
  let total := d + b + s
  let wd := (d * Q16_ONE) / total
  let wb := (b * Q16_ONE) / total
  let ws := Q16_ONE - wd - wb
  { wDrive := wd, wBound := wb, wSynth := ws }

theorem council_partition_of_unity (rawDrive rawBound rawSynth : ℤ) :
    let c := computeCouncil rawDrive rawBound rawSynth
    c.wDrive + c.wBound + c.wSynth = Q16_ONE := by
  dsimp [computeCouncil]
  ring

theorem council_drive_bound_nonneg (rawDrive rawBound rawSynth : ℤ) :
    let c := computeCouncil rawDrive rawBound rawSynth
    0 ≤ c.wDrive ∧ 0 ≤ c.wBound := by
  dsimp [computeCouncil, Q16_ONE]
  have hd : (0 : ℤ) ≤ max 1024 rawDrive := le_trans (by norm_num) (le_max_left 1024 rawDrive)
  have hb : (0 : ℤ) ≤ max 1024 rawBound := le_trans (by norm_num) (le_max_left 1024 rawBound)
  have hs : (0 : ℤ) ≤ max 1024 rawSynth := le_trans (by norm_num) (le_max_left 1024 rawSynth)
  have htot : (0 : ℤ) ≤ max 1024 rawDrive + max 1024 rawBound + max 1024 rawSynth := by linarith
  constructor
  · exact Int.ediv_nonneg (mul_nonneg hd (by norm_num)) htot
  · exact Int.ediv_nonneg (mul_nonneg hb (by norm_num)) htot

/-! ## 4. Persona-Zero Adapter Boundary Collapse (1×1 Scalar Reduction) -/

/-- Any 1×1 matrix algebra over ℚ is strictly commutative, proving zero non-Abelian interiority
    at a scalar runtime adapter boundary. -/
theorem mat1x1_commutative (M N : Matrix (Fin 1) (Fin 1) ℚ) : M * N = N * M := by
  ext i j
  fin_cases i
  fin_cases j
  simp [Matrix.mul_apply, mul_comm]

/-- If a linear readout `f : (Fin 9 → ℚ) → ℚ` is invariant under all coordinate swaps
    on a 9-channel enneract state space, all basis weights must be equal: `f (Pi.single i 1) = f (Pi.single 0 1)`. -/
theorem enneract_perm_invariant_weights
    (f : (Fin 9 → ℚ) → ℚ)
    (h_perm : ∀ (σ : Equiv.Perm (Fin 9)) (v : Fin 9 → ℚ), f (v ∘ σ) = f v)
    (i : Fin 9) :
    f (Pi.single i 1) = f (Pi.single 0 1) := by
  have h_comp : (Pi.single (0 : Fin 9) (1 : ℚ)) ∘ (Equiv.swap (0 : Fin 9) i) = Pi.single i 1 := by
    ext k
    simp only [Function.comp_apply]
    by_cases hk : k = i
    · subst hk
      rw [Equiv.swap_apply_right, Pi.single_eq_same, Pi.single_eq_same]
    · have hk0 : Equiv.swap (0 : Fin 9) i k ≠ 0 := by
        intro h_eq
        have := Equiv.injective (Equiv.swap (0 : Fin 9) i) (h_eq.trans (Equiv.swap_apply_right 0 i).symm)
        exact hk this
      rw [Pi.single_eq_of_ne hk0, Pi.single_eq_of_ne hk]
  rw [← h_comp]
  exact h_perm (Equiv.swap 0 i) (Pi.single 0 1)

end NdhKinBridge
