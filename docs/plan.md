# Project plan

The single source for the project's direction. Phase documents hold the detail and results:
`experiments/<phase>/README.md`. The dated history is in `docs/log.md`.

## Direction (agreed with Giulio, 2026-12-11)

- **End goal: graph-based (decentralized) federated optimization.** Every node is both client
  and server and exchanges messages only with its neighbours in a communication graph. There is
  no central coordinator.
- **Topologies beyond the star**, emulated on the single physical switch: the graph is logical
  (neighbour lists from config), optionally enforced with firewall rules, with per-link delay,
  loss or bandwidth limits via Linux `tc netem`.
- **Goal: resilience, not more computation.** The problems are small. Distribution is studied
  for how the system behaves when nodes fail, links drop or degrade, nodes are slow, or the
  topology changes, not for speed-up.
- **Problems: engineering optimization, not deep learning.** The current ridge problem is
  unconstrained and has an exact optimum, so it stays the validation case. Giulio will provide a
  **constrained** engineering problem for the later phases (e.g. of the economic-dispatch
  kind: local box constraints and a coupling constraint shared by all nodes).
- **The star (coordinator) version still runs on the hardware first** (2.2). It is the
  smallest real multi-board step, it reuses the tested `Node` code, and it is the baseline
  for the resilience story: with a coordinator, one failure stops everything.
- Dropped from the earlier plan: Flower / deep-learning FL (CNN, energy forecasting) and the
  predictive round-time model.

## Phases

| Phase | What | Status |
|---|---|---|
| **1. Communication** | gRPC layer (any node can serve); cost per message ≈ 1.7 ms + size ÷ bandwidth | ✅ Done 2026-11-20 |
| **2. Distributed optimization, validated on ridge** | 2.0 closed form + Giulio's ADMM; 2.1 star consensus ADMM in simulation | ✅ 2.0, 2.1 done 2026-11-27 |
| | 2.2 **Star on the hardware** (2.1 over gRPC): H3+ #1 as dedicated coordinator, workers on the other boards; workers call the coordinator. Done when: Bit-identical to the simulator when all programs run on one machine; across machines (each CPU rounds differently) within 10⁻⁹ of ‖x\*‖ and the same round to 10⁻⁸; each program logs its timings on its own clock | Laptop run ✅ 2026-12-11 (bit-identical). **Next: H3+ + n2l-1** |
| | 2.3 **Decentralized simulator on a graph:** decentralized ADMM; DGD with gradient tracking as baseline; topologies ring, path, grid/torus, star, complete, random. Done when: reaches x\* on every connected graph; convergence vs topology (algebraic connectivity) | |
| | 2.4 **Peer-to-peer gRPC node, then on the boards:** client + server in one process, neighbours from a topology file, synchronous rounds; several processes on one machine match the simulator bit for bit, then all boards with several topologies | |
| **3. Resilience experiments** (main contribution) | Fault injection on the boards: node crash and rejoin, link failure, delay/loss (`tc netem`), stragglers (N2L vs H3+), topology changes; then asynchronous / partial-participation variants. Metrics: still converges? how close to x\*? how fast does it recover? Star with coordinator (2.2, single point of failure) vs ring vs grid vs complete | |
| **4. Constrained engineering problem** | Giulio's problem on the same machinery: local constraints by projection, coupling constraints through duals. Warm-up: the equality-constrained QP in his `QP_MMM` script. Secant dual update (his open problem) stays a side thread, simulation first | Waiting for the problem |
| **5. Write-up** | Report for the 6 credits; workshop paper with Giulio if the resilience results hold | Before 2026-02-15 |

**Hardware track (alongside 2.2, needed by 2.4):** bring all lab boards up with Ansible
(`deploy/ansible/`, how-to in `docs/setup.md` section 8), one command for the whole testbed.
Per-board network setup (static IP, hostname) stays manual (`docs/setup.md` section 4).

## Timeline

| When | What |
|---|---|
| Week of 14 Dec | 2.2 star on the hardware; Ansible for all boards |
| Week of 21 Dec | 2.3 decentralized simulator; start 2.4; short Phase 2 status for Giulio |
| January (exams, light) | Phase 3 fault-injection tooling and first experiments; Phase 4 once the problem arrives |
| 1–15 Feb | Remaining experiments, report, handover (repo, results, draft write-up) |

## Points for future meetings with Giulio

Parked, no action needed now: discussed with him in person when they become relevant.

1. Decentralized algorithm preference: decentralized ADMM, gradient tracking, or both compared?
2. Synchronous rounds first, then asynchronous: fine?
3. Which failures matter most to him: node crash, link loss, delay, stragglers, topology change?
4. The constrained problem: when, what size, and does it come with a reference solution?
5. For the 6 credits: is resilience on the ridge problem (Phases 2–3) enough, with Phase 4 as
   an extension, or is the constrained problem required?
6. Still open from before: his MATLAB objective values (ρ = 0.8) for the exact-match check;
   λ by index vs sorted by |x|; row-wise data split.
