#!/usr/bin/env python3
"""Phase 2.1: consensus ADMM over N simulated nodes, one process (no network).

Usage (from the repo root; needs data/reg/):
    uv run python experiments/02_distributed_optimization/run_consensus.py
    uv run python experiments/02_distributed_optimization/run_consensus.py --no-sweep   # quick
Run it on each machine type (laptop, H3+, N2L): part C gives that machine's compute times.

A. Convergence  for each split and N: gap [%], ||z - x*|| / ||x*||, consensus residual
                per round, at one rho (default 3, the best value found for N >= 2).
B. rho sweep    rounds until ||z - x*|| / ||x*|| < 1e-8, per rho, N and split.
C. Timing       one node's step(z) per node size (Woodbury and dense), and the
                coordinator's aggregation per N: median of repeated calls after warm-up.
                These are the compute inputs to the round-time model.

Writes to results/02_distributed_optimization/<timestamp>_<host>_consensus/:
    convergence.csv, sweep.csv, timing.csv, meta.json,
    fig_gap_vs_rounds.png, fig_rho_sweep.png
"""

from __future__ import annotations

import argparse
import csv
import json
import time
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # file output only, no window
import matplotlib.pyplot as plt
import numpy as np

from edge_fl.distopt.consensus import (
    Node,
    consensus_admm,
    consensus_objective_curve,
    consensus_residual,
    split_rows,
)
from edge_fl.distopt.problem import (
    DEFAULT_DATA_DIR,
    RidgeProblem,
    gap_percent,
    load_ridge,
    objective,
    relative_error,
)
from edge_fl.distopt.reference import closed_form
from edge_fl.distopt.runinfo import machine_info, new_run_dir

REPO = Path(__file__).resolve().parents[2]
OUT_ROOT = REPO / "results" / "02_distributed_optimization"
TARGET = 1e-8  # Phase 2.1 "reaches x*" threshold on ||z - x*|| / ||x*||

# Categorical palette slots in fixed order; one color per N, same in every figure.
COLORS = ("#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17")


def first_below(err: np.ndarray, target: float = TARGET) -> int | None:
    hit = np.flatnonzero(err < target)
    return int(hit[0]) if hit.size else None


def write_csv(path: Path, rows: list[dict[str, object]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as fh:
        # csv defaults to "\r\n" on every OS; the repo stores text with "\n".
        w = csv.DictWriter(fh, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)


def style(ax: plt.Axes) -> None:
    ax.grid(True, which="major", color="#dddddd", linewidth=0.6)
    ax.grid(True, which="minor", color="#f0f0f0", linewidth=0.4)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)


def time_calls(fn, repeats: int, warmup: int) -> tuple[float, float, float]:  # type: ignore[no-untyped-def]
    """Median, 10th and 90th percentile of one call, in microseconds."""
    for _ in range(warmup):
        fn()
    ns = np.empty(repeats)
    for r in range(repeats):
        t0 = time.perf_counter_ns()
        fn()
        ns[r] = time.perf_counter_ns() - t0
    p10, med, p90 = np.percentile(ns / 1e3, [10, 50, 90])
    return float(med), float(p10), float(p90)


def timing_rows(
    prob: RidgeProblem, n_list: list[int], rho: float, repeats: int, warmup: int
) -> list[dict[str, object]]:
    rng = np.random.default_rng(0)
    z = rng.standard_normal(prob.p) * 0.01
    rows: list[dict[str, object]] = []
    sizes = sorted({len(r) for n in n_list for r in split_rows(prob.m, n)})
    for local_solve in ("woodbury", "dense_inv"):
        for m_i in sizes if local_solve == "woodbury" else [max(sizes)]:
            node = Node(prob.A[:m_i], prob.b[:m_i], rho, 1.0, local_solve)
            med, p10, p90 = time_calls(lambda node=node: node.step(z), repeats, warmup)
            rows.append(
                {"what": "node_step", "local_solve": local_solve, "rows": m_i, "n_nodes": "",
                 "median_us": f"{med:.2f}", "p10_us": f"{p10:.2f}", "p90_us": f"{p90:.2f}"}
            )  # fmt: skip
    z_div = prob.lam + rho
    for n in n_list:
        replies = [rng.standard_normal(prob.p) for _ in range(n)]

        def aggregate(replies: list[np.ndarray] = replies) -> np.ndarray:
            total = np.zeros(prob.p)
            for w in replies:
                total += w
            return total / z_div

        med, p10, p90 = time_calls(aggregate, repeats, warmup)
        rows.append(
            {"what": "aggregate", "local_solve": "", "rows": "", "n_nodes": n,
             "median_us": f"{med:.2f}", "p10_us": f"{p10:.2f}", "p90_us": f"{p90:.2f}"}
        )  # fmt: skip
    return rows


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    ap.add_argument("--n-nodes", type=int, nargs="+", default=[1, 2, 3, 6])
    ap.add_argument("--split", nargs="+", default=["contiguous", "shuffled"])
    ap.add_argument("--rho", type=float, default=3.0)
    ap.add_argument("--relax", type=float, default=1.0)
    ap.add_argument("--iters", type=int, default=600)
    ap.add_argument("--sweep-rho", type=float, nargs="+", default=[0.3, 0.8, 1.5, 3, 6, 10, 30])
    ap.add_argument("--sweep-iters", type=int, default=3000)
    ap.add_argument("--no-sweep", action="store_true", help="skip part B (the slow part)")
    ap.add_argument("--timing-repeats", type=int, default=1000)
    ap.add_argument("--timing-warmup", type=int, default=100)
    ap.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    ap.add_argument("--out", type=Path, default=OUT_ROOT)
    args = ap.parse_args(argv)

    prob = load_ridge(args.data_dir)
    x_star = closed_form(prob)
    f_star = objective(prob, x_star)
    print(f"problem: A {prob.m}x{prob.p}; f* = {f_star:.12g}")
    color = {n: COLORS[i % len(COLORS)] for i, n in enumerate(args.n_nodes)}

    # --- A. convergence --------------------------------------------------------
    conv_rows: list[dict[str, object]] = []
    summary: list[dict[str, object]] = []
    curves: dict[tuple[str, int], np.ndarray] = {}
    for split in args.split:
        for n in args.n_nodes:
            t0 = time.perf_counter()
            tr = consensus_admm(prob, n, args.rho, args.iters, args.relax, split=split)
            sim_s = time.perf_counter() - t0
            gap = gap_percent(consensus_objective_curve(prob, tr), f_star)
            err = relative_error(tr.z, x_star)
            res = consensus_residual(tr)
            curves[split, n] = gap
            k8 = first_below(err)
            summary.append(
                {"split": split, "n_nodes": n, "rows_per_node": [len(r) for r in tr.splits],
                 "first_round_below_1e-8": k8, "final_rel_error": float(err[-1]),
                 "simulation_seconds": sim_s}
            )  # fmt: skip
            print(f"A {split:<10} N={n}: <1e-8 at round {k8}, final err {err[-1]:.1e}")
            for k in range(1, tr.iters + 1):
                conv_rows.append(
                    {"split": split, "n_nodes": n, "round": k, "gap_percent": f"{gap[k]:.17g}",
                     "rel_error": f"{err[k]:.17g}", "consensus_residual": f"{res[k]:.17g}"}
                )  # fmt: skip

    # --- B. rho sweep ----------------------------------------------------------
    sweep_rows: list[dict[str, object]] = []
    if not args.no_sweep:
        for split in args.split:
            for n in args.n_nodes:
                for rho in args.sweep_rho:
                    tr = consensus_admm(
                        prob, n, rho, args.sweep_iters, args.relax, split=split, keep_local=False
                    )
                    k8 = first_below(relative_error(tr.z, x_star))
                    sweep_rows.append(
                        {"split": split, "n_nodes": n, "rho": rho,
                         "rounds_to_1e-8": "" if k8 is None else k8,
                         "max_rounds": args.sweep_iters}
                    )  # fmt: skip
                print(f"B {split:<10} N={n}: rounds per rho = "
                      + ", ".join(f"{r['rho']}:{r['rounds_to_1e-8'] or '>max'}"
                                  for r in sweep_rows[-len(args.sweep_rho):]))  # fmt: skip

    # --- C. timing -------------------------------------------------------------
    t_rows = timing_rows(prob, args.n_nodes, args.rho, args.timing_repeats, args.timing_warmup)
    for r in t_rows:
        label = f"node {r['local_solve']} {r['rows']} rows" if r["what"] == "node_step" \
            else f"aggregate N={r['n_nodes']}"  # fmt: skip
        print(f"C {label:<28} median {float(str(r['median_us'])):9.1f} us")

    # --- outputs ---------------------------------------------------------------
    out = new_run_dir(args.out, "consensus")
    write_csv(out / "convergence.csv", conv_rows)
    if sweep_rows:
        write_csv(out / "sweep.csv", sweep_rows)
    write_csv(out / "timing.csv", t_rows)
    meta = {
        "step": "2.1 consensus simulator",
        "rho": args.rho, "relax": args.relax, "iters": args.iters,
        "sweep_rho": None if args.no_sweep else args.sweep_rho,
        "sweep_iters": args.sweep_iters, "target_rel_error": TARGET,
        "timing": {"repeats": args.timing_repeats, "warmup": args.timing_warmup},
        "f_star": f_star, "runs": summary, **machine_info(),
    }  # fmt: skip
    (out / "meta.json").write_text(
        json.dumps(meta, indent=2) + "\n", encoding="utf-8", newline="\n"
    )

    fig, axes = plt.subplots(1, len(args.split), figsize=(6 * len(args.split), 4.2),
                             sharey=True, layout="constrained", squeeze=False)  # fmt: skip
    for ax, split in zip(axes[0], args.split, strict=True):
        for n in args.n_nodes:
            gap = curves[split, n]
            ax.semilogy(np.arange(1, gap.size), gap[1:], color=color[n], linewidth=1.6,
                        label=f"N = {n}")  # fmt: skip
        ax.set_title(f"{split.capitalize()} split", loc="left")
        ax.set_xlabel("Round")
        style(ax)
    axes[0][0].set_ylabel("Gap to optimum [%]")
    axes[0][-1].legend(frameon=False, title="Nodes")
    fig.suptitle(f"Consensus ADMM, simulated, ρ = {args.rho:g}", x=0.01, ha="left")
    fig.savefig(out / "fig_gap_vs_rounds.png", dpi=150)
    plt.close(fig)

    if sweep_rows:
        fig, axes = plt.subplots(1, len(args.split), figsize=(6 * len(args.split), 4.2),
                                 sharey=True, layout="constrained", squeeze=False)  # fmt: skip
        for ax, split in zip(axes[0], args.split, strict=True):
            for n in args.n_nodes:
                mine = [r for r in sweep_rows if r["split"] == split and r["n_nodes"] == n]
                pts = [(float(str(r["rho"])), float(str(r["rounds_to_1e-8"])))
                       for r in mine if r["rounds_to_1e-8"] != ""]  # fmt: skip
                if pts:
                    xs, ys = zip(*pts, strict=True)
                    ax.loglog(xs, ys, color=color[n], linewidth=1.6, marker="o", markersize=5,
                              label=f"N = {n}")  # fmt: skip
            ax.set_title(f"{split.capitalize()} split", loc="left")
            ax.set_xlabel("ρ")
            style(ax)
        axes[0][0].set_ylabel(f"Rounds to ‖z - x*‖/‖x*‖ < {TARGET:g}")
        axes[0][-1].legend(frameon=False, title="Nodes")
        fig.suptitle(
            f"Rounds needed vs ρ (points missing: not reached in {args.sweep_iters} rounds)",
            x=0.01,
            ha="left",
        )
        fig.savefig(out / "fig_rho_sweep.png", dpi=150)
        plt.close(fig)

    print(f"wrote {out.relative_to(REPO) if out.is_relative_to(REPO) else out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
