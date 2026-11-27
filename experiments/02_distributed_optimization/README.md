# Phase 2: Distributed optimization

This is the living document for Phase 2: plan, status, results and decisions. Update it at
the end of each step. The dated log at the bottom keeps the history.

## Goal

Before running federated learning on the boards, prove that the distributed machinery is
correct against a problem whose exact optimum is known. Phase 2 solves Giulio's weighted
ridge problem centrally, then with consensus ADMM in simulation, then over gRPC on the
boards, and measures where the time goes. It is **time-boxed to about 1–2 weeks**. The main
part of the project is Phase 3 (federated learning).

## The problem

$$\min_x\; f(x) = \tfrac12\|Ax-b\|^2 + \tfrac12\,x^\top W x,\qquad W = \operatorname{diag}(\lambda)$$

| | Size | Content |
|---|---|---|
| `A` | 62 × 2000 | Colon-cancer gene expression: 62 patients, 2000 genes, entries in {−2, 0, 2} |
| `b` | 62 | Labels ±1 (40 × −1, 22 × +1), **in blocks, not shuffled** |
| `λ` | 2000 | Weights from 3.72 down to 0.84, applied **by column index**, as in Giulio's MATLAB |

There are more unknowns than samples, so A has a large null space. Every λ > 0, so f is
strongly convex and has exactly one minimizer, which comes from a closed form:
**(AᵀA + W) x\* = Aᵀb**.

Data: `data/reg/` (gitignored, so it stays local). Giulio's MATLAB script:
`data/reg/ridgeregreesion_final.asv`.

## Plan and status

| Step | Where | What | Done when | Status |
|---|---|---|---|---|
| **2.0** Reference | Laptop | Closed-form x\*; NumPy port of Giulio's ADMM | Curve matches his MATLAB run (ρ = 0.8, 80 iterations) | ✅ Done 2026-11-27. Exact MATLAB comparison waits for his values (Q3) |
| **2.1** Simulator | Laptop | Consensus ADMM over N row slices in one process, Woodbury local solves, Phase 1 time model | N = 1 equals 2.0; N ≥ 2 reaches x\* (relative error < 10⁻⁸) | Next |
| **2.2** On the boards | H3+ coordinator, workers on n2l-1 and H3+ | Same algorithm over gRPC | Matches the simulator run on the same machine bit for bit; across machines within ~10⁻¹² | |
| **2.3** Where time goes | 2 boards | Per-round compute vs communication; dense vs Woodbury; predicted vs measured | Phase 1 model predicts round time within ~10% | |
| **2.4** Grid | Simulation, spot checks on boards | ρ, ×1.618, residual balancing, splits (contiguous vs shuffled), N | Rounds and time to a 10⁻³ % gap | |
| **2.5** Decentralized | 4–6 boards | DGD and DGD with gradient tracking; ring vs fully connected | Accuracy after a fixed time budget | Only if Giulio wants it |

**Rules agreed for all steps:** float64 throughout; fixed summation order in every
aggregation (so runs are reproducible); explicit split strategy; no subtracting timestamps
taken on different boards (clocks agree only to 0.1–1 ms); no "speedup" framing (62 × 2000
solves in under a second on one machine; the point is correctness and cost breakdown).

## Results

### 2.0 Reference (2026-11-27, laptop, NumPy 2.4.6 + OpenBLAS)

Run: `results/02_distributed_optimization/2026-11-27_163414_reference/`

![ADMM gap curve](../../results/02_distributed_optimization/2026-11-27_163414_reference/fig_gap.png)

| | Value |
|---|---|
| f\* | 0.0212358796291 |
| Gradient residual at x\* | 6.7 × 10⁻¹⁶ (machine precision) |
| x\* vs an independent 62 × 62 dual solve | agree to 1.9 × 10⁻¹² |
| cond(AᵀA + W) | 1.4 × 10⁵ (eigenvalues 0.84 … 1.2 × 10⁵) |

| ρ = 0.8 | Plain ADMM | Dual step × 1.618 |
|---|---|---|
| Gap after 10 iterations | 1.4 % | 0.012 % |
| Gap after 20 iterations | 0.0093 % | 5.4 × 10⁻⁶ % |
| First iteration with ‖x − x\*‖/‖x\*‖ < 10⁻⁸ | 37 | 22 |
| Final relative error (80 iterations) | 9.9 × 10⁻¹¹ | 9.9 × 10⁻¹¹ |
| Time for 80 iterations | 0.5 s | 0.6 s |

**How to read it**
- Plain ADMM converges linearly: a straight line on the log plot, with the gap shrinking by
  about ×0.4 per iteration. The ×1.618 dual step is about 1.7 times faster.
- **Accuracy floor of 10⁻¹⁰.** This comes from the explicit `inv(AᵀA + ρI)`, kept on purpose to
  mirror Giulio's code. Solving exactly each iteration reaches 2.8 × 10⁻¹². Step 2.1
  (Woodbury) removes it.
- **The gap is not monotone, and that is expected.** Giulio's objective puts the data term at x and the
  regularizer at z. Early on x ≠ z, so f_k can be below f\*, and |f_k − f\*| dips where it
  crosses (the notch at k ≈ 8). Below about 10⁻¹¹ % the curve is float64 rounding noise.

## Log

Newest at the top. Findings, decisions and anything surprising.

### 2026-11-27: Step 2.0 done

- Ported the closed form and Giulio's ADMM (plain and ×1.618) to NumPy:
  `src/edge_fl/distopt/problem.py` (data, objective, metrics) and `reference.py` (solvers).
  Experiment script: `run_reference.py`. Tests: `tests/test_distopt_reference.py` (a random
  15 × 40 problem runs in CI; checks on the real data run locally only).
- **Derivations** (kept in the `reference.py` docstrings):
  ∇f = Aᵀ(Ax − b) + Wx = 0 gives the closed form. From the augmented Lagrangian
  L = ½‖Ax − b‖² + ½zᵀWz + μᵀ(x − z) + (ρ/2)‖x − z‖²: the x-step solves
  (AᵀA + ρI)x = Aᵀb + ρz − μ; the z-step solves (W + ρI)z = ρx + μ (elementwise); and
  μ ← μ + relax·ρ(x − z).
- **Decision:** keep the one-off `inv` in 2.0 to stay close to MATLAB. Re-solving each iteration
  would cost about 8 × 10⁹ flops per iteration, and NumPy alone cannot reuse a Cholesky factor.
- **Giulio's figure:** the legend labels are swapped. The curves are plotted in the order ADMM,
  Gen-ADMM, Nesterov-ADMM, but the legend reads 'ADMM', 'Nst-ADMM', 'Gen-ADMM'.
- The `convergencedata_*.xls` files were written in 2018 (author "humayoo"). They come from the
  paper's experiments, not from his script, so the exact MATLAB match still needs his values.

## Open questions for Giulio

1. For the 6 credits, is a working FL phase required, or can Phase 3 be the secant research?
2. Is applying λ by index, as in your MATLAB code, intended, rather than sorted by |x| as in
   the paper?
3. Could you share your MATLAB objective values for ADMM at ρ = 0.8, so I can check the
   Python port matches exactly?
4. Is splitting the data by rows (samples) across nodes what you want?
5. (Minor) The legend in `ridgeregreesion_final` swaps the Nesterov and generalized ADMM labels.

## How to run

```bash
uv run python experiments/02_distributed_optimization/run_reference.py          # 2.0, Giulio's settings
uv run python experiments/02_distributed_optimization/run_reference.py --rho 0.5 --iters 200
uv run pytest tests/test_distopt_reference.py
```

## Link to Phase 1

The vectors exchanged here are 2000 float64 = 16 KB. Phase 1 shows that in this range each
message costs a fixed **~1.7 ms when the H3+ serves, ~3.7 ms when an N2L serves**, almost
regardless of size. So the cost of a method is set by **how many communication rounds** it
needs, not by how many bytes it sends. Expect step 2.3 to show communication dominating
each round.

**Code:** `src/edge_fl/distopt/` · **Config:** [`config.yaml`](config.yaml) ·
**Outputs:** `results/02_distributed_optimization/`
