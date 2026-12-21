# Mid-project progress presentation: outline

Target: **about 10 minutes**, 12 main slides, then 3 backup slides kept for questions.
Audience: Prof. Ferro (supervisor). Deck: `midterm_2026-12.pptx`, script:
`midterm_2026-12_script.md`, generator: `build_midterm_deck.js`.

The earlier deck (`progress_report_2026-12.pptx`, 21 slides, about 15 min) was written before
step 2.2 ran on the boards. This one is shorter, adds the 2.2 hardware results and the
repository structure, and splits the talk into "done" and "next".

| # | Section | Slide (action title) | Exhibit | Time |
|---|---|---|---|---|
| 1 | Intro | Title: Edge FL testbed, mid-project progress | — | 0:20 |
| 2 | Intro | Goal: measure how distributed optimization behaves on real, heterogeneous edge boards | Research question + "why hardware" | 0:50 |
| 3 | Intro | Where I am: Phases 0, 1 and steps 2.0–2.2 done; 2.3 is next | Phase timeline with status | 0:40 |
| 4 | Done | The testbed: one x86 coordinator and ARM boards on a private gigabit subnet | Network diagram | 0:50 |
| 5 | Done | The repository is organised so every run is reproducible and traceable | Folder tree + design principles | 1:10 |
| 6 | Done | Phase 1: gRPC reaches 86–89 % of the raw link; small messages cost a fixed ~1.7 ms | Bar chart raw vs gRPC + key numbers | 1:00 |
| 7 | Done | Phase 2 method: star consensus ADMM on a ridge problem with a known exact optimum | Problem + star diagram (z down, wᵢ up, 16 KB) | 1:00 |
| 8 | Done | Phase 2 simulation: exact optimum to 10⁻¹², and ρ must be tuned per number of nodes | Line chart rounds vs ρ (log) | 1:00 |
| 9 | Done | Step 2.2 on the boards: matches the simulator to 2.5 × 10⁻¹², and the N2L is the straggler | Stacked bars compute vs exchange + results | 1:00 |
| 10 | Done | Three lessons that shape the next phases | 3 cards | 0:40 |
| 11 | Next | Next: decentralized graphs, then fault injection on the boards | Timeline Dec → Feb + Phase 3 design | 1:10 |
| 12 | Close | Summary and questions for you | 3 takeaways + open questions | 0:40 |
| B1 | Backup | Rounds to 10⁻⁸ for every ρ, N and split | Table | — |
| B2 | Backup | Node-step time on each machine | Table | — |
| B3 | Backup | Phase 1 numbers in full | Table | — |

Total main talk: about 10:20 at a calm pace; slides 7 and 10 can be shortened if time is tight.

## Key messages (what the audience should remember)

1. The testbed works end to end: boards talk gRPC at close to the raw link speed.
2. The distributed algorithm is correct: it reaches the exact optimum, on x86 and ARM, and the
   real multi-board run matches the simulator.
3. Communication and the slowest node, not computation, set the cost of a round, which is why
   the next phases look at decentralized graphs and resilience to faults.

## Honest status of Phase 2

Steps 2.0, 2.1 and 2.2 are done (2.2 on the boards on 11 December). Steps 2.3 (decentralized
simulator) and 2.4 (peer-to-peer node on the boards) are still open in `docs/plan.md`, so the
deck presents Phase 2 as "star version done, graph version next", not as finished.
