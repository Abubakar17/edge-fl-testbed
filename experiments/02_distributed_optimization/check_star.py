#!/usr/bin/env python3
"""Phase 2.2: check a star run (coordinator + workers) against the simulator.

Usage (from the repo root, after copying every board's run folder into one place):
    uv run python experiments/02_distributed_optimization/check_star.py
    uv run python experiments/02_distributed_optimization/check_star.py --run-id 2026-12-11_162129

Finds the folders of one run (same run id: <run_id>_<host>_star-coordinator and
<run_id>_<host>_star-worker<i>), reruns the simulator here with the coordinator's settings,
and compares every z history with it:
  - all programs ran on one machine, and it is this one -> must be bit-identical;
  - programs ran on different machines (e.g. H3+ and n2l-1), or elsewhere -> each CPU rounds
    slightly differently, so: max ||z_k - z_sim_k|| / ||x*|| within TOLERANCE, and the same
    round to reach 1e-8.
Also summarizes the timings each program measured on its own clock.
Writes check.md into the coordinator's folder. Exit code 0 = pass, 1 = fail.
"""

from __future__ import annotations

import argparse
import csv
import json
import platform
import sys
from pathlib import Path

import numpy as np

from edge_fl.distopt.consensus import consensus_admm
from edge_fl.distopt.problem import DEFAULT_DATA_DIR, load_ridge, relative_error
from edge_fl.distopt.reference import closed_form

REPO = Path(__file__).resolve().parents[2]
RESULTS = REPO / "results" / "02_distributed_optimization"
TOLERANCE = 1e-9  # relative to ||x*||; measured cross-machine differences are ~1e-11
TARGET = 1e-8


def find_run(root: Path, run_id: str | None) -> tuple[Path, list[Path]]:
    """The coordinator folder and the worker folders (sorted by worker id) of one run."""
    coords = sorted(root.glob("*_star-coordinator"))
    if run_id:
        coords = [c for c in coords if c.name.startswith(run_id + "_")]
    if not coords:
        raise SystemExit(
            f"no star-coordinator folder{' for ' + run_id if run_id else ''} in {root}"
        )
    coord = coords[-1]  # latest
    rid = json.loads((coord / "meta.json").read_text(encoding="utf-8"))["settings"]["run_id"]
    workers = sorted(root.glob(f"{rid}_*_star-worker*"),
                     key=lambda p: int(p.name.rsplit("worker", 1)[1]))  # fmt: skip
    return coord, workers


def column(path: Path, name: str) -> np.ndarray:
    with path.open(encoding="utf-8") as fh:
        return np.array([float(r[name]) for r in csv.DictReader(fh)])


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Check a Phase 2.2 star run against the simulator")
    ap.add_argument("--results", type=Path, default=RESULTS)
    ap.add_argument("--run-id", default=None, help="default: the latest run")
    ap.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    args = ap.parse_args(argv)
    # Windows consoles default to cp1252, which cannot show ρ, ‖ or ✅: never crash on that.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[union-attr]

    coord, workers = find_run(args.results, args.run_id)
    cmeta = json.loads((coord / "meta.json").read_text(encoding="utf-8"))
    s = cmeta["settings"]
    wmetas = [json.loads((w / "meta.json").read_text(encoding="utf-8")) for w in workers]
    lines = [f"# Star run {s['run_id']}", "",
             f"N = {s['n_workers']}, ρ = {s['rho']:g}, relax = {s['relax']:g}, "
             f"{s['rounds']} rounds, {s['split']} split. "
             f"Checked on {platform.node()}.", ""]  # fmt: skip
    ok = True

    # --- completeness
    found = sorted(m["worker_id"] for m in wmetas)
    if found != list(range(s["n_workers"])):
        lines.append(
            f"- **Missing worker folders:** found {found}, expected 0..{s['n_workers'] - 1}"
        )
        ok = False
    for name, m in [("coordinator", cmeta)] + [(f"worker {m['worker_id']}", m) for m in wmetas]:
        if m["status"] != "complete":
            lines.append(f"- **{name} did not complete:** {m['status']} ({m.get('error')})")
            ok = False

    # --- correctness vs simulator
    prob = load_ridge(args.data_dir)
    x_star = closed_form(prob)
    local_solve = wmetas[0]["local_solve"] if wmetas else "woodbury"
    sim = consensus_admm(prob, s["n_workers"], s["rho"], s["rounds"], s["relax"],
                         split=s["split"], local_solve=local_solve, seed=s["seed"],
                         keep_local=False).z  # fmt: skip
    hosts = {cmeta["host"]} | {m["host"] for m in wmetas}
    same_machine = hosts == {platform.node()}
    host_list = ", ".join(sorted(hosts))
    rule = (
        "bit-identical (all programs ran on this machine)"
        if same_machine
        else f"within {TOLERANCE:g} of ‖x*‖ and same round to 1e-8 (hosts: {host_list})"
    )
    lines += ["## Correctness", "", f"Rule: {rule}.", "",
              "| Program | Host | Bit-identical | max ‖z - z_sim‖/‖x*‖ "
              "| Round < 1e-8 (sim) | Pass |",
              "|---|---|---|---|---|---|"]  # fmt: skip
    k_sim = int(np.flatnonzero(relative_error(sim, x_star) < TARGET)[0])
    for name, folder, m in [("coordinator", coord, cmeta)] + [
        (f"worker {m['worker_id']}", w, m) for w, m in zip(workers, wmetas, strict=True)
    ]:
        z = np.load(folder / "z_history.npy")
        if z.shape != sim.shape:
            lines.append(f"| {name} | {m['host']} | – | shape {z.shape} vs {sim.shape} | – | ❌ |")
            ok = False
            continue
        identical = bool(np.array_equal(z, sim))
        diff = float(np.max(np.linalg.norm(z - sim, axis=1)) / np.linalg.norm(x_star))
        hits = np.flatnonzero(relative_error(z, x_star) < TARGET)
        k = int(hits[0]) if hits.size else None
        passed = identical if same_machine else (diff <= TOLERANCE and k == k_sim)
        ok &= passed
        lines.append(f"| {name} | {m['host']} | {'yes' if identical else 'no'} | {diff:.1e} | "
                     f"{k} ({k_sim}) | {'✅' if passed else '❌'} |")  # fmt: skip

    # --- timings, each on its own clock
    lines += ["", "## Timings (each program's own clock)", "",
              "| Program | Host | Compute median / p90 | Exchange median / p90 | Compute share |",
              "|---|---|---|---|---|"]  # fmt: skip
    for w, m in zip(workers, wmetas, strict=True):
        if not (w / "rounds.csv").exists():
            continue
        c, x = column(w / "rounds.csv", "compute_us") / 1e3, column(w / "rounds.csv", "exchange_ms")
        share = np.median(c) / (np.median(c) + np.median(x)) * 100
        lines.append(f"| worker {m['worker_id']} | {m['host']} | "
                     f"{np.median(c):.3f} / {np.percentile(c, 90):.3f} ms | "
                     f"{np.median(x):.3f} / {np.percentile(x, 90):.3f} ms | "
                     f"{share:.0f} % |")  # fmt: skip
    if (coord / "rounds.csv").exists():
        with (coord / "rounds.csv").open(encoding="utf-8") as fh:
            last = [int(r["last_worker"]) for r in csv.DictReader(fh)]
        spread = column(coord / "rounds.csv", "first_to_last_ms")
        counts = ", ".join(f"worker {i}: {last.count(i)}×" for i in range(s["n_workers"]))
        lines += ["", f"Coordinator ({cmeta['host']}): last to arrive: {counts}. "
                  f"First-to-last arrival spread: median {np.median(spread):.3f} ms, "
                  f"p90 {np.percentile(spread, 90):.3f} ms. Total "
                  f"{cmeta['seconds_first_update_to_last_round']:.2f} s "
                  f"for {s['rounds']} rounds."]  # fmt: skip

    lines += ["", f"**Overall: {'PASS' if ok else 'FAIL'}**", ""]
    text = "\n".join(lines)
    (coord / "check.md").write_text(text, encoding="utf-8", newline="\n")
    print(text)
    print(f"wrote {coord / 'check.md'}")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
