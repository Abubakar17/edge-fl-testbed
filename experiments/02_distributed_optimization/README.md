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
| **2.0** Reference | Laptop (+ H3+ check) | Closed-form x\*; NumPy port of Giulio's ADMM | Curve matches his MATLAB run (ρ = 0.8, 80 iterations) | ✅ Done 2026-11-27. Exact MATLAB comparison waits for his values (Q3) |
| **2.1** Simulator | Laptop; timing part on each board type | Consensus ADMM over N row slices in one process, Woodbury local solves, Phase 1 time model | N = 1 equals 2.0; N ≥ 2 reaches x\* (relative error < 10⁻⁸) | ✅ Correctness done 2026-11-27. To do: board compute timings (H3+, n2l-1), then the round-time model |
| **2.2** On the boards | H3+ coordinator, workers on n2l-1 and H3+ | Same algorithm over gRPC | Matches the simulator run on the same machine bit for bit; across machines within ~10⁻¹⁰ | |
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

**Same run on the H3+** (`2026-11-27_164313_reference/`, Intel N6005, Linux, the same NumPy 2.4.6
and OpenBLAS build): f\* is bit-identical, the iteration counts are identical (37 / 22), and all
14 tests pass. The ADMM iterates are **not** bit-identical: they differ by at most 3.5 × 10⁻¹²
(plain) and 6.3 × 10⁻¹¹ (×1.618) in error to x\*, and the inv() floor lands at 3.4 × 10⁻¹¹
instead of 9.9 × 10⁻¹¹. OpenBLAS picks its kernels per CPU, so the same software rounds
differently on different processors.
→ **Bit-identity can only be required on the same machine** (this is the 2.2 rule).

### 2.1 Consensus simulator (2026-11-27, laptop)

Run: `results/02_distributed_optimization/2026-11-27_165104_Bakars-PC_consensus/`

**Correctness**
- N = 1 with `local_solve="dense_inv"` is **bit-identical** to 2.0 (z, x, μ and the objective,
  all 80 iterations, both dual steps). The node/coordinator plumbing does exactly what 2.0 does.
- N = 1 with Woodbury matches 2.0 to 6.5 × 10⁻¹¹ (2.0's own floor) and ends at 2–6 × 10⁻¹²:
  no inv() floor.
- N ≥ 2 reaches x\*, with final error about 2 × 10⁻¹².

![Consensus ADMM gap vs rounds](../../results/02_distributed_optimization/2026-11-27_165104_Bakars-PC_consensus/fig_gap_vs_rounds.png)

Rounds until ‖z − x\*‖/‖x\*‖ < 10⁻⁸ (3000 rounds max):

| ρ | 0.3 | 0.8 | 1.5 | 3 | 6 | 10 | 30 |
|---|---|---|---|---|---|---|---|
| N = 1 | 95 | 39 | **36** | 62 | 116 | 187 | 544 |
| N = 2 contiguous / shuffled | – / – | 1157 / 1677 | 591 / 867 | **196** / 348 | 289 / **318** | 389 / 458 | 1080 / 1084 |
| N = 3 contiguous / shuffled | – / – | 1285 / 1725 | 640 / 875 | **276** / **305** | 427 / 461 | 625 / 645 | 1616 / 1636 |
| N = 6 contiguous / shuffled | – / – | 1168 / 1320 | **493** / 580 | 501 / **492** | 805 / 801 | 1138 / 1203 | – / – |

![Rounds vs rho](../../results/02_distributed_optimization/2026-11-27_165104_Bakars-PC_consensus/fig_rho_sweep.png)

**How to read it**
- **The best ρ depends on N.** Giulio's ρ = 0.8 is close to the best value for N = 1, but needs about 1200
  rounds for N ≥ 2, against about 200–500 at ρ ≈ 3. The curve is U-shaped. When ρ is too small,
  each node fits its own rows and the nodes take a long time to agree. When ρ is too large, every
  node stays close to z and each round makes little progress.
- **More nodes need more rounds** (best case 36 → 196 → 276 → 493): each node sees fewer
  rows (a rank-10 to rank-31 slice of a 2000-dimensional problem).
- **The shuffled split is not easier** (it is slower for N = 2). What matters is how informative each node's rows are,
  not the label mix.
- **N = 6 spirals:** the regular dips in its gap curve are the objective crossing f\* again
  and again, while the envelope falls steadily.

**Compute per round (laptop; median of 1000 calls after 100 warm-up calls)**

| | Time |
|---|---|
| Node step, Woodbury, 10 / 21 / 31 / 62 rows | ≈ 40 / 60 / 70 / 100 µs |
| Node step, dense 2000 × 2000 inverse | ≈ 1 ms |
| Coordinator aggregation, N = 1 … 6 | 6–11 µs |

Laptop timings vary by about ±30% between runs. Compare with Phase 1: **one message costs about 1.7 ms**.
Compute is therefore only a few % of a round, so on the boards the round time will be set by
messaging unless they are more than 10× slower than the laptop. The board numbers come next.

## Log

Newest at the top. Findings, decisions and anything surprising.

### 2026-11-27 (later): Step 2.1 simulator done (correctness)

- `src/edge_fl/distopt/consensus.py`: `split_rows` (contiguous / shuffled, seeded),
  `Node` (private A_i, b_i; local x_i, μ_i; `step(z)` returns w_i = ρx_i + μ_i),
  `consensus_admm` (coordinator, fixed-order sum), metrics. Script: `run_consensus.py`.
  Tests: `tests/test_distopt_consensus.py`.
- **Derivation.** With L = Σᵢ[½‖Aᵢxᵢ − bᵢ‖² + μᵢᵀ(xᵢ − z) + (ρ/2)‖xᵢ − z‖²] + ½zᵀWz:
  - node: (AᵢᵀAᵢ + ρI)xᵢ = Aᵢᵀbᵢ + ρz − μᵢ;
  - coordinator: (W + NρI)z = Σᵢ(ρxᵢ + μᵢ);
  - node: μᵢ ← μᵢ + relax·ρ(xᵢ − z).
  - Fixed-point check: with all xᵢ = z, the equations add up to (AᵀA + W)z = Aᵀb.
- **Woodbury:** (ρI + AᵢᵀAᵢ)⁻¹ = (1/ρ)[I − Aᵢᵀ(ρI + AᵢAᵢᵀ)⁻¹Aᵢ]. Each node solves an mᵢ × mᵢ system
  instead of a 2000 × 2000 one. It is about 40× faster than the dense 2.0 path, and has no inv() floor.
- **Messages per round, as 2.2 will run them:** z goes down to each node (16 KB) and wᵢ comes back
  up (16 KB). Each node applies its dual step with the new z before its local step. The raw data
  never leaves a node.
- **Found:** ρ = 0.8 is a poor choice for N ≥ 2 (about 1200 rounds); ρ ≈ 3 needs 196–501. This was first
  mistaken for a bug, then shown to be slow convergence: the error keeps falling to 4.6 × 10⁻¹²
  at ρ = 0.8, N = 2, after 2000 rounds.
- **Found:** the laptop and the H3+ run the same NumPy and OpenBLAS but are not bit-identical (see 2.0
  results). Every run now records the host, and its folder is named `<time>_<host>_<kind>`.
- **Decision:** the per-round history of xᵢ and μᵢ is optional (`keep_local=False`). It costs 288 MB
  for 3000 rounds at N = 6, too much for a 2–4 GB N2L.
- **Timing:** one-off readings on the laptop jump around (e.g. 79 µs vs about 45 µs for 20 rows, right after
  the sweep), so part C uses 100 warm-up and 1000 timed calls and reports the median.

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
uv run python experiments/02_distributed_optimization/run_consensus.py          # 2.1, about 40 s on the laptop
uv run python experiments/02_distributed_optimization/run_consensus.py --no-sweep   # skip the rho sweep
uv run pytest tests/test_distopt_reference.py tests/test_distopt_consensus.py
```

**On a board** (data is gitignored, so copy it once):

```bash
scp -r data/reg odroid@192.168.50.1:~/edge-fl-testbed/data/        # laptop → board, once
ssh odroid@192.168.50.1
cd ~/edge-fl-testbed && git pull && uv sync --frozen
uv run python experiments/02_distributed_optimization/run_consensus.py
# then, on the laptop, copy the run folder back:
scp -r odroid@192.168.50.1:~/edge-fl-testbed/results/02_distributed_optimization/<run folder> results/02_distributed_optimization/
```

## Link to Phase 1

The vectors exchanged here are 2000 float64 = 16 KB. Phase 1 shows that in this range each
message costs a fixed **~1.7 ms when the H3+ serves, ~3.7 ms when an N2L serves**, almost
regardless of size. So the cost of a method is set by **how many communication rounds** it
needs, not by how many bytes it sends. Expect step 2.3 to show communication dominating
each round.

**Code:** `src/edge_fl/distopt/` · **Config:** [`config.yaml`](config.yaml) ·
**Outputs:** `results/02_distributed_optimization/`
