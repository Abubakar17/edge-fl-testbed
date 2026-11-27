#!/usr/bin/env python3
"""Phase 2.0: closed-form optimum and centralized ADMM on Giulio's weighted ridge problem.

Usage (from the repo root; needs data/reg/A.csv, b.csv, lambda.txt):
    uv run python experiments/02_distributed_optimization/run_reference.py
    uv run python experiments/02_distributed_optimization/run_reference.py --rho 0.5 --iters 200

Defaults reproduce Giulio's MATLAB figure: rho = 0.8, 80 iterations, plain ADMM
(relax = 1) and "gen ADMM" (relax = 1.618).

Writes to results/02_distributed_optimization/<timestamp>_reference/:
    gap.csv       per iteration and variant: gap [%], ||x_k - x*|| / ||x*||, ||x_k - z_k||
    meta.json     settings, f*, checks on x*, and the machine/BLAS it ran on
    fig_gap.png   gap [%] vs iteration, log scale (Giulio's figure)
"""

from __future__ import annotations

import argparse
import csv
import json
import platform
import sys
import time
from datetime import datetime
from pathlib import Path

import matplotlib

matplotlib.use("Agg")  # file output only, no window
import matplotlib.pyplot as plt
import numpy as np

from edge_fl.distopt.problem import (
    DEFAULT_DATA_DIR,
    gap_percent,
    load_ridge,
    objective,
    objective_curve,
    optimality_residual,
    primal_residual,
    relative_error,
)
from edge_fl.distopt.reference import admm, closed_form

REPO = Path(__file__).resolve().parents[2]
OUT_ROOT = REPO / "results" / "02_distributed_optimization"

# Categorical slots 1-2 of the validated default palette (blue, orange), fixed order.
COLORS = ("#257de0", "#f47230", "#00b894", "#f2a600")


def variant_name(relax: float) -> str:
    return "ADMM" if relax == 1.0 else f"ADMM, dual step x{relax:g}"


def blas_name() -> str:
    """Which BLAS NumPy is linked against (rounding differs between them)."""
    try:
        cfg = np.show_config(mode="dicts")  # type: ignore[call-arg]
        return str(cfg["Build Dependencies"]["blas"]["name"])
    except Exception:
        return "unknown"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[1])
    ap.add_argument("--rho", type=float, default=0.8)
    ap.add_argument("--iters", type=int, default=80)
    ap.add_argument("--relax", type=float, nargs="+", default=[1.0, 1.618])
    ap.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    ap.add_argument("--out", type=Path, default=OUT_ROOT)
    args = ap.parse_args(argv)

    prob = load_ridge(args.data_dir)
    print(f"problem: A {prob.m}x{prob.p}, b {prob.m}, lambda {prob.p}")

    # --- exact optimum ---------------------------------------------------------
    t0 = time.perf_counter()
    x_star = closed_form(prob)
    t_closed = time.perf_counter() - t0
    f_star = objective(prob, x_star)
    resid = optimality_residual(prob, x_star)
    print(f"x*: f* = {f_star:.12g}, gradient residual {resid:.1e}, {t_closed * 1e3:.0f} ms")

    # --- ADMM variants ---------------------------------------------------------
    rows: list[dict[str, object]] = []
    curves: dict[str, np.ndarray] = {}
    summary: dict[str, dict[str, object]] = {}
    for relax in args.relax:
        name = variant_name(relax)
        t0 = time.perf_counter()
        trace = admm(prob, args.rho, args.iters, relax)
        elapsed = time.perf_counter() - t0
        gap = gap_percent(objective_curve(prob, trace), f_star)
        err = relative_error(trace.x, x_star)
        res = primal_residual(trace)
        curves[name] = gap
        below = np.flatnonzero(err < 1e-8)
        summary[name] = {
            "relax": relax,
            "seconds": elapsed,
            "final_gap_percent": float(gap[-1]),
            "final_rel_error": float(err[-1]),
            "first_iter_rel_error_below_1e-8": int(below[0]) if below.size else None,
        }
        for k in range(1, trace.iters + 1):
            rows.append(
                {
                    "variant": name,
                    "relax": relax,
                    "iter": k,
                    "gap_percent": f"{gap[k]:.17g}",
                    "rel_error": f"{err[k]:.17g}",
                    "primal_residual": f"{res[k]:.17g}",
                }
            )
        print(
            f"{name:<24} gap@{args.iters} = {gap[-1]:.2e} %, rel err {err[-1]:.1e}, "
            f"<1e-8 at k = {summary[name]['first_iter_rel_error_below_1e-8']}, "
            f"{elapsed * 1e3:.0f} ms"
        )

    # --- write outputs ---------------------------------------------------------
    out = args.out / f"{datetime.now():%Y-%m-%d_%H%M%S}_reference"
    out.mkdir(parents=True, exist_ok=False)

    with (out / "gap.csv").open("w", newline="", encoding="utf-8") as fh:
        # csv defaults to "\r\n" on every OS; the repo stores text with "\n".
        w = csv.DictWriter(fh, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)

    meta = {
        "step": "2.0 reference",
        "rho": args.rho,
        "iters": args.iters,
        "problem": {"m": prob.m, "p": prob.p, "lambda": "by column index (lambda.txt)"},
        "f_star": f_star,
        "x_star_gradient_residual": resid,
        "x_star_seconds": t_closed,
        "variants": summary,
        "host": platform.node(),
        "machine": platform.machine(),
        "python": sys.version.split()[0],
        "numpy": np.__version__,
        "blas": blas_name(),
    }
    # newline="\n": write_text would otherwise turn "\n" into "\r\n" on Windows.
    (out / "meta.json").write_text(
        json.dumps(meta, indent=2) + "\n", encoding="utf-8", newline="\n"
    )

    fig, ax = plt.subplots(figsize=(7, 4.2), layout="constrained")
    for color, (name, gap) in zip(COLORS, curves.items(), strict=False):
        ax.semilogy(np.arange(1, gap.size), gap[1:], color=color, linewidth=1.6, label=name)
    ax.set_xlabel("Iteration")
    ax.set_ylabel("Gap to optimum [%]")
    ax.set_title(f"Centralized ADMM on the weighted ridge problem (ρ = {args.rho:g})", loc="left")
    ax.grid(True, which="major", color="#dddddd", linewidth=0.6)
    ax.grid(True, which="minor", color="#f0f0f0", linewidth=0.4)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    ax.legend(frameon=False)
    fig.savefig(out / "fig_gap.png", dpi=150)
    plt.close(fig)

    print(f"wrote {out.relative_to(REPO) if out.is_relative_to(REPO) else out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
