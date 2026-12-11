# Star run 2026-12-11_163359

N = 1, ρ = 3, relax = 1, 300 rounds, contiguous split. Checked on Bakars-PC.

## Correctness

Rule: within 1e-09 of ‖x*‖ and same round to 1e-8 (hosts: n2l-1, odroid-H3).

| Program | Host | Bit-identical | max ‖z - z_sim‖/‖x*‖ | Round < 1e-8 (sim) | Pass |
|---|---|---|---|---|---|
| coordinator | odroid-H3 | no | 2.5e-12 | 62 (62) | ✅ |
| worker 0 | n2l-1 | no | 2.5e-12 | 62 (62) | ✅ |

## Timings (each program's own clock)

| Program | Host | Compute median / p90 | Exchange median / p90 | Compute share |
|---|---|---|---|---|
| worker 0 | n2l-1 | 1.656 / 1.751 ms | 4.629 / 4.875 ms | 26 % |

Coordinator (odroid-H3): last to arrive: worker 0: 300×. First-to-last arrival spread: median 0.000 ms, p90 0.000 ms. Total 1.88 s for 300 rounds.

**Overall: PASS**
