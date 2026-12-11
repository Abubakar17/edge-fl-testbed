# Phase 3: Resilience (replaces the earlier deep-learning FL plan)

Re-planned 2026-12-11 with Giulio: instead of Flower / deep-learning FL, Phase 3 studies how
**decentralized** (graph-based) optimization behaves on the real testbed when things go wrong.
The aim is resilience, not speed-up. Direction: [`docs/plan.md`](../../docs/plan.md).

**Faults to inject**
- Node crash and rejoin (kill / restart a node's process, or unplug a board).
- Link failure (block one neighbour pair with firewall rules).
- Degraded links: delay, jitter, loss, bandwidth limits per link with Linux `tc netem`.
- Stragglers: the N2L boards are about 3–4× slower per step than the H3+ (Phase 2.1 timings).
- Topology changes during a run.

**Questions**
- Does the algorithm still converge, and how close to the exact optimum x\*?
- How fast does it recover after a fault?
- Which topologies degrade gracefully (ring, grid, complete) and which do not (star: single
  point of failure)?
- Synchronous vs asynchronous / partial-participation updates under stragglers.

Validation problem: Giulio's ridge problem (exact x\* known). Later: his constrained problem.

**Code:** `src/edge_fl/` (to be added) · **Config:** [`config.yaml`](config.yaml) ·
**Outputs:** `results/03_resilience/`
