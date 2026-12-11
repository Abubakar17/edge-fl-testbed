# Star run 2026-12-11_163803

N = 2, ρ = 3, relax = 1, 300 rounds, contiguous split. Checked on Bakars-PC.

## Correctness

Rule: within 1e-09 of ‖x*‖ and same round to 1e-8 (hosts: n2l-1, odroid-H3).

| Program | Host | Bit-identical | max ‖z - z_sim‖/‖x*‖ | Round < 1e-8 (sim) | Pass |
|---|---|---|---|---|---|
| coordinator | odroid-H3 | no | 2.5e-12 | 196 (196) | ✅ |
| worker 0 | n2l-1 | no | 2.5e-12 | 196 (196) | ✅ |
| worker 1 | odroid-H3 | no | 2.5e-12 | 196 (196) | ✅ |

## Timings (each program's own clock)

| Program | Host | Compute median / p90 | Exchange median / p90 | Compute share |
|---|---|---|---|---|
| worker 0 | n2l-1 | 1.046 / 1.141 ms | 2.979 / 3.115 ms | 26 % |
| worker 1 | odroid-H3 | 0.196 / 0.218 ms | 3.938 / 4.127 ms | 5 % |

Coordinator (odroid-H3): last to arrive: worker 0: 298×, worker 1: 2×. First-to-last arrival spread: median 3.138 ms, p90 3.284 ms. Total 139.61 s for 300 rounds.

**Overall: PASS**
