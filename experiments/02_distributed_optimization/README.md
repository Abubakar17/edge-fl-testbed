# Phase 2: Distributed optimization

This is the living document for Phase 2: plan, status, results and decisions. Update it at
the end of each step. The dated log at the bottom keeps the history.

## Goal

Prove that the distributed machinery is correct against a problem whose exact optimum is
known, first in a star (coordinator) setup, then on general graphs where every node is client
and server. Phase 2 solves Giulio's weighted ridge problem centrally, with star consensus ADMM,
and with decentralized algorithms on several topologies, in simulation and then on the boards.
Direction for the whole project (resilience, graph-based, constrained problems later):
[`docs/plan.md`](../../docs/plan.md).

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
| **2.1** Simulator | Laptop; timing part on each board type | Consensus ADMM over N row slices in one process, Woodbury local solves | N = 1 equals 2.0; N ≥ 2 reaches x\* (relative error < 10⁻⁸) | ✅ Done 2026-11-27, including compute timings on the laptop, H3+ and n2l-1. Round-time prediction model dropped (decision 2026-11-27) |
| **2.2** Star on the hardware | H3+ #1 coordinator; workers on the other boards | 2.1 over gRPC: workers send wᵢ, the coordinator replies with z (it sums in fixed worker order); each program logs its timings on its own clock | Bit-identical to the simulator when all programs run on one machine; across machines (each CPU rounds differently) within 10⁻⁹ of ‖x\*‖ and the same round to 10⁻⁸ | ✅ Done 2026-12-11: laptop, then boards (H3+ coordinator; N = 1 n2l-1, N = 2 n2l-1 + H3+) |
| **2.3** Decentralized simulator | Laptop | Decentralized ADMM on a graph (no coordinator); DGD with gradient tracking as baseline; topologies ring, path, grid/torus, star, complete, random | Reaches x\* on every connected graph; convergence vs topology (algebraic connectivity) | |
| **2.4** Peer-to-peer node, then boards | Laptop (several processes), then all boards (Ansible) | One process = client + server; neighbours from a topology file; synchronous rounds over gRPC | Matches the simulator bit for bit on the same machine; on the boards within ~10⁻¹⁰ | |

Re-planned 2026-12-11 after the discussion with Giulio: graph topologies added (2.3–2.4); the
star still runs on the hardware first (2.2), as the baseline for the resilience phase; the
ρ grid and DGD as separate steps are dropped.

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

**Same script on the boards (2026-11-27)**

Runs: `2026-11-27_165420_odroid-H3_consensus/` (H3+, x86_64, 4 cores) and
`2026-11-27_165744_n2l-1_consensus/` (n2l-1, aarch64, 6 cores). Both use NumPy 2.4.6 and OpenBLAS.

| Node step, Woodbury (median of 1000) | Laptop | H3+ | n2l-1 |
|---|---|---|---|
| 10–11 rows (N = 6) | 41–43 µs | 59–62 µs | 183–192 µs |
| 20–21 rows (N = 3) | 45–61 µs | 74–77 µs | 258–270 µs |
| 31 rows (N = 2) | 70 µs | 94 µs | 367 µs |
| 62 rows (N = 1) | 102 µs | 173 µs | 855 µs |
| Dense 2000 × 2000 (the 2.0 path) | 0.97 ms | 3.2 ms | 4.0 ms |
| Coordinator aggregation, N = 1 → 6 | 6–11 µs | 10–18 µs | 32–58 µs |

- **The H3+ is about 1.3–1.7× slower than the laptop. The n2l-1 is about 3–4× slower than the H3+** (5× at 62 rows).
  This is the fast/slow (straggler) gap between the board types.
- **The H3+ timings are very steady** (10th percentile within 1% of the median; 90th percentile about 40% higher, so
  there are occasional slow calls). The Windows laptop is much noisier.
- **Convergence is identical on all three machines:** the same rounds to 10⁻⁸ for every N and split.
  f\* on the ARM board differs in the 17th digit (one rounding step).
- **Compute vs communication per round:** a node step on n2l-1 takes 0.2–0.4 ms, against about 2.6–4.6 ms of
  messaging (Phase 1: 1.7–3.7 ms fixed + about 0.9 ms for 16 KB each way). **Communication should be about
  90% or more of each round**, so the number of rounds (i.e. the choice of ρ) is the biggest lever on total time.

### 2.2 Star over gRPC (2026-12-11, laptop: 1 coordinator + 2 workers as separate programs)

Three separate processes talking real gRPC over 127.0.0.1 (no cable). N = 2, ρ = 3, 250 rounds.
Check: `check_star.py` → `check.md` in the coordinator's run folder (scratch run, not kept).

| | Result |
|---|---|
| z history of coordinator, worker 0, worker 1 (251 × 2000) | **Bit-identical** to `consensus_admm` on the same laptop |
| Round to 10⁻⁸ | 196 (same as the simulator); final error 1.9 × 10⁻¹¹ |
| Worker compute / exchange per round (median) | 0.18 ms / 1.28 ms, so compute is 13 % of a round |
| Total | 0.38 s for 250 rounds |

Compute is slower than in 2.1 (0.07 ms) because three processes, each with its own OpenBLAS
threads, share the laptop's CPU. On the boards each worker has its own board.

**On the boards (2026-12-11)**: coordinator on the H3+ (192.168.50.1), ρ = 3, 300 rounds.
Check: `check.md` in each coordinator folder. The `z_history.npy` files (4.7 MB each) are kept
out of git; `rounds.csv`, `meta.json` and `check.md` are committed.

| | N = 1 (`2026-12-11_163359_*`) | N = 2 (`2026-12-11_163803_*`) |
|---|---|---|
| Workers | worker 0 on n2l-1 (all 62 rows) | worker 0 on n2l-1 (rows 0–30), worker 1 on the H3+ (rows 31–61, via 127.0.0.1) |
| max ‖z − z_sim‖ / ‖x\*‖ | 2.5 × 10⁻¹² | 2.5 × 10⁻¹² (all three programs) |
| Round to 10⁻⁸ (simulator) | 62 (62) | 196 (196) |
| n2l-1 compute / exchange (median) | 1.66 / 4.63 ms | 1.05 / 2.98 ms |
| H3+ worker compute / exchange (median) | – | 0.20 / 3.94 ms |
| Last to arrive at the coordinator | – | n2l-1 in 298 of 300 rounds |
| First-to-last arrival spread (median) | – | 3.14 ms |
| Time per round (steady state) | about 6.3 ms | about 4.2 ms |

- **Both PASS.** Not bit-identical (x86 + ARM mixed), as expected; 400× inside the 10⁻⁹ tolerance.
- **n2l-1 is the straggler.** The H3+ worker computes in 0.2 ms and then waits about 3.9 ms for
  n2l-1's reply to reach the coordinator. Every round runs at the pace of the slowest node:
  this is the star's synchronous barrier, measured.
- **The N = 2 "Total" in `check.md` (139.6 s) is not the run time.** Round 0 includes 138.4 s
  of waiting for worker 1 to be started (the coordinator times from the first update). The
  299 later rounds took about 1.25 s. To fix later: report round 0 separately.
- **To look into later:** n2l-1 compute in the run is about 2–3× the 2.1 measurement (1.66 vs
  0.86 ms for 62 rows; 1.05 vs 0.37 ms for 31 rows). The run times more per round (bytes →
  vector, dual step) and is not warmed up like 2.1 part C. Exchange is also about 2 ms above
  the Phase 1 call time.

## Log

Newest at the top. Findings, decisions and anything surprising.

### 2026-12-11 (later): Step 2.2 runs on the boards

- N = 1 (n2l-1 worker) and N = 2 (n2l-1 + H3+ workers), coordinator on the H3+: both within
  2.5 × 10⁻¹² of the simulator and converge in the same round (62 and 196). Results above.
- First straggler measurement: n2l-1 arrives last in 298 of 300 rounds; the H3+ worker
  spends about 95 % of each round waiting.
- Open (not urgent): compute in the run is 2–3× the 2.1 benchmark on n2l-1; round 0 inflates
  the coordinator's "Total" when workers start late.

### 2026-12-11: Step 2.2 code done, laptop run bit-identical

- New: `protos/star.proto` (Join once, Exchange per round; vectors as raw little-endian float64
  bytes), `star_common.py` (settings, bytes ↔ vector), `star_coordinator.py` (server:
  barrier with `threading.Condition`, fixed-order sum, timeout, thread pool N + 2),
  `star_worker.py` (client: wait for the coordinator, join, keep its own rows, `Node.step`,
  timings), `check_star.py` (compares a run with the simulator), `tests/test_distopt_star.py`.
- `consensus.z_step` is now one function shared by the simulator and the coordinator, so both
  run exactly the same operations.
- The coordinator loads only λ, never A or b. The coordinator sends the settings to each worker
  at Join (one source of truth), along with the run id that every board uses to name its folder.
- **Corrected rule:** a mixed run (coordinator on x86, worker on ARM) cannot be bit-identical
  to any single-machine simulation, because the run itself mixes two CPUs. Bit-identity is
  required only when every program runs on one machine; otherwise within 10⁻⁹ of ‖x\*‖ and the
  same round to 10⁻⁸.
- Each board still holds the full data file and keeps only its rows (same maths as if it
  only ever had them).

### 2026-11-27 (end of day): board timings, 2.1 closed

- Ran `run_consensus.py` on the H3+ and n2l-1 (results above). The n2l-1 is about 3–4× slower than the
  H3+ per node step. Rounds to 10⁻⁸ are identical on all machines.
- **Decision (Abubakar):** no round-time prediction model. 2.1 is closed without it, and 2.3
  measures the compute/communication split directly on the boards instead of checking a
  prediction.
- **Proposed for 2.2, not yet confirmed:** the workers call the coordinator (the H3+ runs the only
  gRPC server). Phase 1 measured about 1.7 ms per call when the H3+ serves against about 3.7 ms when an N2L
  serves, so this should save about 2 ms per round. It is also how FL frameworks (Flower) connect clients.
- Copying results back: `scp -r <user>@<board>:<remote folder> <local folder>`. Source and
  destination are two separate arguments (a missing space caused an error today).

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

## Next steps

Pick up here. In order:

1. ~~**2.2 on the boards**~~ done 2026-12-11 (N = 1 and N = 2, both PASS).
2. **2.2 code (done 2026-12-11, kept for reference):**
   - `.proto` service for one round: the worker sends its id, round number and
     wᵢ = ρxᵢ + μᵢ as raw float64 bytes; the coordinator replies with the new z once every
     worker has sent its reply, summing in fixed worker order (not arrival order).
   - The worker wraps `consensus.Node` unchanged; the coordinator reuses the z-step of
     `consensus_admm`. The coordinator (H3+ #1) does not also run a worker, so its timing stays clean.
   - Bring-up: 1 worker (n2l-1), then N = 2, then all available workers.
   - ρ per N from the simulator: about 3 for N = 2–4; about 1.5 for N ≥ 6 (N = 8: 364 rounds at 1.5,
     618 at 3).
   - Check: every node's z history equals the simulator run on the same machine, bit for bit;
     across machines within about 10⁻¹⁰. Each node logs compute and waiting time on its own clock.
3. **2.3 decentralized simulator.** Derive decentralized ADMM on a graph (each node keeps xᵢ
   and a dual; per round it sends xᵢ to its neighbours, solves a local problem pulled toward
   their values, updates its dual from the disagreement). Split the regularizer as W/N per node so
   the sum is the original problem; the local solve stays Woodbury (diagonal + low rank).
   Topology builders (ring, path, grid/torus, star, complete, random) and the graph Laplacian.
   Check: x\* reached on every connected graph; rounds vs algebraic connectivity.
   Baseline: DGD with gradient tracking.
4. **Ansible for all lab boards** (`docs/setup.md` section 8), once more than 2 boards are needed.

## Open questions for Giulio

Current list: [`docs/plan.md`](../../docs/plan.md). Answered 2026-12-11: the main deliverable
is graph-based decentralized federated optimization with a resilience focus (not deep-learning
FL); a constrained problem will follow. Earlier list, for the record:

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

**2.2 star, on the laptop** (three terminals, any start order):

```bash
uv run python -m edge_fl.distopt.star_coordinator --n-workers 2 --rho 3 --rounds 250
uv run python -m edge_fl.distopt.star_worker --worker-id 0
uv run python -m edge_fl.distopt.star_worker --worker-id 1
uv run python experiments/02_distributed_optimization/check_star.py
```

**2.2 star, on the boards** (coordinator on the H3+ at 192.168.50.1, worker on n2l-1):

```bash
# H3+ (one terminal):
uv run python -m edge_fl.distopt.star_coordinator --n-workers 1 --rho 3 --rounds 300
# n2l-1:
uv run python -m edge_fl.distopt.star_worker --worker-id 0 --coordinator 192.168.50.1:50061
# laptop: copy both run folders back (scp, as below), then
uv run python experiments/02_distributed_optimization/check_star.py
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
