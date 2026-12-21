# Mid-project progress presentation: outline

Target: **about 11 minutes**, 14 main slides, then 3 backup slides kept for questions.
Audience: Prof. Ferro (supervisor). Deck: `midterm_2026-12.pptx`, script:
`midterm_2026-12_script.md`, generator: `build_midterm_deck.js`.

The earlier deck (`progress_report_2026-12.pptx`, 21 slides, about 15 min) was written before
step 2.2 ran on the boards. This one is shorter, adds the 2.2 hardware results, and also
covers the repository structure, why gRPC, and how time is kept on the testbed.

## Framing: where federated learning fits

The project is a **federated learning testbed**. After the meeting of 11 December it focuses on
**decentralized federated optimization** (no deep learning, no Flower). The deck uses three terms
consistently:

| Term | Meaning | In the project |
|---|---|---|
| Centralized optimization | One machine has all the data and solves directly | Reference solution x\* (step 2.0) |
| Federated, server-based (star) | Data stays on each client; a coordinator (FL server) only combines their vectors | Steps 2.1–2.2, done |
| Federated, decentralized (graph) | No server; each node talks only to its neighbours | Steps 2.3–2.4, then Phase 3 |

The H3+ "coordinator" is the FL server of the star. It is **not** centralized optimization: it
never sees the data, only 16 KB vectors.

## Slides

| # | Section | Slide (action title) | Exhibit | Time |
|---|---|---|---|---|
| 1 | Intro | Federated optimization on a real edge testbed | Title | 0:15 |
| 2 | Intro | Measure how federated optimization behaves on real, heterogeneous edge boards | Research question, what "federated" means | 0:45 |
| 3 | Intro | Three ways to solve the same problem; the project moves from left to right | Centralized · star · graph diagrams | 0:50 |
| 4 | Intro | Where I am: Phases 0 and 1 and steps 2.0–2.2 done; 2.3 next | Phase timeline with status | 0:30 |
| 5 | Done | The testbed: one x86 server board and ARM client boards on a private gigabit subnet | Network diagram, baseline, Ansible in one line | 0:40 |
| 6 | Done | Keeping time: chrony syncs the clocks, and every duration is timed on one board | Problem, chrony config, `perf_counter_ns` rule | 0:50 |
| 7 | Done | The repository is organised so every run is reproducible and traceable | Folder tree + principles | 0:55 |
| 8 | Done | Why gRPC: direct, typed calls between boards, with no broker in the middle | What gRPC is + gRPC vs MQTT table | 0:50 |
| 9 | Done | Phase 1: gRPC reaches 86–89 % of the raw link; small messages cost ~1.7 ms | Bar chart raw vs gRPC | 0:45 |
| 10 | Done | Server-based federated ADMM on a ridge problem with a known exact optimum | Problem + star diagram (FL server, clients) | 0:45 |
| 11 | Done | Exact optimum to 10⁻¹², and ρ must be tuned per number of clients | Line chart rounds vs ρ (log) | 0:45 |
| 12 | Done | Step 2.2 on the boards: matches the simulator to 2.5 × 10⁻¹²; the N2L is the straggler | Stacked bars compute vs exchange | 0:50 |
| 13 | Next | Next: decentralized federated optimization, then fault injection on the boards | Timeline Dec → Feb + Phase 3 design | 0:55 |
| 14 | Close | Summary and the proposed path forward | Takeaways (incl. lessons) + recommended next steps | 0:45 |
| B1 | Backup | Rounds to 10⁻⁸ for every ρ, N and split | Table | — |
| B2 | Backup | Node-step time on each machine | Table | — |
| B3 | Backup | Phase 1 numbers in full | Table | — |

Total: about 11 minutes at a calm pace. If time is short, slides 7 (repository) and 11
(simulation) shorten best; the lessons slide of the first version is folded into slide 14.

## Key messages

1. This is federated learning: data stays on each board, only model vectors travel.
2. The testbed works end to end: gRPC between boards runs at close to raw link speed, with
   clocks kept in sync by chrony and every duration timed on one board.
3. The server-based federated ADMM is correct, on x86 and ARM and on the real boards.
4. Rounds and the slowest client, not computation, set the cost, and a server is a single
   point of failure, so decentralized graphs and resilience come next.

## Honest status of Phase 2

Steps 2.0, 2.1 and 2.2 are done (2.2 on the boards on 11 December). Steps 2.3 (decentralized
simulator) and 2.4 (peer-to-peer node on the boards) are still open in `docs/plan.md`.
