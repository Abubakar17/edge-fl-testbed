"""Phase 2.2: a star worker, a gRPC client (runs on each worker board).

Start-up:
  1. Connect to the coordinator, waiting for it if it is not up yet (wait_for_ready), so
     the start order of the programs does not matter.
  2. Join as worker i; receive the run settings (N, rho, rounds, split) from the coordinator.
  3. Load the data and keep only this worker's rows (consensus.split_rows, as the simulator).
     Note: every board holds a copy of the full file and discards the other rows; the
     maths is the same as if each board only ever had its own rows.
  4. Build consensus.Node, the same class the simulator uses, unchanged.

Each round k:
  compute   w_i = node.step(z)        (dual step + local Woodbury solve)
  exchange  send w_i, wait for z      (network both ways + waiting at the barrier)
Both are timed on this machine's clock only.

Run (from the repo root):
    uv run python -m edge_fl.distopt.star_worker --worker-id 0 --coordinator 127.0.0.1:50061
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import platform
import time
from pathlib import Path

import grpc
import numpy as np

from edge_fl.comms.options import message_size_options
from edge_fl.distopt.consensus import LocalSolve, Node, split_rows
from edge_fl.distopt.problem import DEFAULT_DATA_DIR, load_ridge
from edge_fl.distopt.protos import star_pb2, star_pb2_grpc
from edge_fl.distopt.runinfo import machine_info
from edge_fl.distopt.star_common import DEFAULT_STAR_PORT, RunSettings, from_bytes, to_bytes

log = logging.getLogger(__name__)
OUT_ROOT = Path(__file__).resolve().parents[3] / "results" / "02_distributed_optimization"


class StarWorker:
    """One worker's whole run: join, load its rows, loop over rounds, save."""

    def __init__(
        self,
        worker_id: int,
        coordinator: str,
        data_dir: Path = DEFAULT_DATA_DIR,
        local_solve: LocalSolve = "woodbury",
        connect_timeout_s: float = 600.0,
        call_timeout_s: float = 900.0,
    ) -> None:
        self.worker_id = worker_id
        self.coordinator = coordinator
        self.data_dir = data_dir
        self.local_solve: LocalSolve = local_solve
        self.connect_timeout_s = connect_timeout_s
        self.call_timeout_s = call_timeout_s  # > coordinator's timeouts, so it reports first

        self.settings: RunSettings | None = None
        self.rows: np.ndarray | None = None
        self.z_history: list[np.ndarray] = []
        self.round_log: list[dict[str, object]] = []
        self.error: str | None = None
        self.seconds_total: float | None = None

    def run(self) -> None:
        channel = grpc.insecure_channel(self.coordinator, options=message_size_options())
        stub = star_pb2_grpc.StarStub(channel)
        try:
            cfg = stub.Join(
                star_pb2.JoinRequest(worker_id=self.worker_id),
                wait_for_ready=True,  # keep trying until the coordinator is up
                timeout=self.connect_timeout_s,
            )
            s = self.settings = RunSettings.from_proto(cfg)
            log.info("joined run %s: N=%d, rho=%g, %d rounds, %s split",
                     s.run_id, s.n_workers, s.rho, s.rounds, s.split)  # fmt: skip

            prob = load_ridge(self.data_dir)
            if prob.p != s.dim:
                raise ValueError(f"data has {prob.p} columns, coordinator says dim = {s.dim}")
            self.rows = split_rows(prob.m, s.n_workers, s.split, s.seed)[self.worker_id]  # type: ignore[arg-type]
            node = Node(prob.A[self.rows], prob.b[self.rows], s.rho, s.relax, self.local_solve)
            log.info("worker %d holds %d rows", self.worker_id, self.rows.size)

            z = np.zeros(s.dim)
            self.z_history = [z]
            t_start = time.perf_counter()
            for k in range(s.rounds):
                t0 = time.perf_counter()
                w = node.step(z)  # compute
                t1 = time.perf_counter()
                reply = stub.Exchange(  # send w_i, wait at the barrier, receive z
                    star_pb2.Update(worker_id=self.worker_id, round=k, w=to_bytes(w)),
                    timeout=self.call_timeout_s,
                )
                t2 = time.perf_counter()
                if reply.round != k:
                    raise RuntimeError(f"asked for round {k}, got round {reply.round}")
                z = from_bytes(reply.z, s.dim)
                self.z_history.append(z)
                self.round_log.append(
                    {"round": k, "compute_us": f"{(t1 - t0) * 1e6:.2f}",
                     "exchange_ms": f"{(t2 - t1) * 1e3:.4f}"}
                )  # fmt: skip
                if (k + 1) % 50 == 0 or k + 1 == s.rounds:
                    log.info("round %d/%d", k + 1, s.rounds)
            self.seconds_total = time.perf_counter() - t_start
        except grpc.RpcError as e:
            self.error = f"{e.code().name}: {e.details()}"  # type: ignore[attr-defined]
            log.error("stopped: %s", self.error)
        finally:
            channel.close()

    def save(self, out_root: Path) -> Path:
        """Write z_history.npy, rounds.csv and meta.json to this worker's run folder."""
        run_id = self.settings.run_id if self.settings else "no-run"
        host = "".join(c if c.isalnum() or c in "-_" else "-" for c in platform.node())
        out = out_root / f"{run_id}_{host}_star-worker{self.worker_id}"
        out.mkdir(parents=True, exist_ok=False)
        if self.z_history:
            np.save(out / "z_history.npy", np.array(self.z_history))
        if self.round_log:
            with (out / "rounds.csv").open("w", newline="", encoding="utf-8") as fh:
                w = csv.DictWriter(fh, fieldnames=list(self.round_log[0]), lineterminator="\n")
                w.writeheader()
                w.writerows(self.round_log)
        done = self.settings is not None and len(self.round_log) == self.settings.rounds
        meta = {
            "step": "2.2 star worker",
            "worker_id": self.worker_id,
            "coordinator": self.coordinator,
            "settings": self.settings.__dict__ if self.settings else None,
            "rows": self.rows.tolist() if self.rows is not None else None,
            "local_solve": self.local_solve,
            "status": "complete" if done and not self.error else "failed",
            "error": self.error,
            "rounds_done": len(self.round_log),
            "seconds_total": self.seconds_total,
            **machine_info(),
        }
        (out / "meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8",
                                       newline="\n")  # fmt: skip
        return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Phase 2.2 star worker (gRPC client)")
    ap.add_argument("--worker-id", type=int, required=True)
    ap.add_argument("--coordinator", default=f"127.0.0.1:{DEFAULT_STAR_PORT}",
                    help="host:port of the coordinator (boards: 192.168.50.1:50061)")  # fmt: skip
    ap.add_argument("--local-solve", choices=["woodbury", "dense_inv"], default="woodbury")
    ap.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    ap.add_argument("--out", type=Path, default=OUT_ROOT)
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    worker = StarWorker(args.worker_id, args.coordinator, args.data_dir, args.local_solve)
    worker.run()
    out = worker.save(args.out)
    log.info("wrote %s", out)
    return 1 if worker.error else 0


if __name__ == "__main__":
    raise SystemExit(main())
