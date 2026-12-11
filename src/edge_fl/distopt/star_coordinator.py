"""Phase 2.2: the star coordinator, a gRPC server (runs on H3+ #1).

It holds only the run settings and lambda (the regularizer 1/2 z'Wz is its term); it never
sees A or b, which stay with the workers.

One round k:
  1. Workers call Exchange(worker i, round k, w_i) in any order. Each call stores its w_i
     and then waits (a barrier).
  2. The call that brings the N-th w_i closes the round: it sums the w_i in worker order
     0..N-1 (not arrival order), computes z with consensus.z_step (the same function as
     the simulator), and wakes every waiting call.
  3. Each call returns the new z to its worker.

Concurrency: every waiting call holds a server thread, so the thread pool has N + 2
threads (fewer would deadlock: the last worker could never get in). Shared state is
guarded by one threading.Condition (a lock + "wait until notified").

Timeouts: if a worker sends nothing for ``timeout_s`` the round fails for everyone. This
is the star's single point of weakness, and a Phase 3 measurement. Round 0 gets the
longer ``join_timeout_s``, since workers are started by hand on different boards.

Recorded on this machine's clock only (never subtracted from another board's clock):
every z, and per round the spread between first and last arrival (how long the fast
workers waited for the slowest), which worker came last, and the z-step time.

Run (from the repo root):
    uv run python -m edge_fl.distopt.star_coordinator --n-workers 1 --rho 3 --rounds 300
"""

from __future__ import annotations

import argparse
import csv
import json
import logging
import platform
import threading
import time
from collections.abc import Callable
from concurrent import futures
from datetime import datetime
from pathlib import Path

import grpc
import numpy as np

from edge_fl.comms.options import message_size_options
from edge_fl.distopt.consensus import z_divisor, z_step
from edge_fl.distopt.problem import DEFAULT_DATA_DIR, load_lambda
from edge_fl.distopt.protos import star_pb2, star_pb2_grpc
from edge_fl.distopt.runinfo import machine_info
from edge_fl.distopt.star_common import DEFAULT_STAR_PORT, RunSettings, from_bytes, to_bytes

log = logging.getLogger(__name__)
OUT_ROOT = Path(__file__).resolve().parents[3] / "results" / "02_distributed_optimization"


class StarCoordinator(star_pb2_grpc.StarServicer):
    """The Star service (see protos/star.proto)."""

    def __init__(
        self,
        settings: RunSettings,
        lam: np.ndarray,
        timeout_s: float = 60.0,
        join_timeout_s: float = 600.0,
    ) -> None:
        if lam.shape != (settings.dim,):
            raise ValueError(f"lambda has {lam.size} values, settings say dim = {settings.dim}")
        self.settings = settings
        self.z_div = z_divisor(lam, settings.n_workers, settings.rho)
        self.timeout_s = timeout_s
        self.join_timeout_s = join_timeout_s

        self._cond = threading.Condition()  # guards everything below
        self._round = 0  # the round being collected
        self._pending: dict[int, np.ndarray] = {}  # worker id -> w_i for this round
        self._arrived: dict[int, float] = {}  # worker id -> arrival time (perf_counter)
        self.z_history: list[np.ndarray] = [np.zeros(settings.dim)]  # z_0 = 0, z_1, ...
        self.round_log: list[dict[str, object]] = []
        self.joined: set[int] = set()
        self.failed: str | None = None
        self.done = threading.Event()  # set when all rounds are closed, or on failure
        self.t_first_update: float | None = None
        self.t_last_close: float | None = None

    # ------------------------------------------------------------------ RPCs
    def Join(
        self, request: star_pb2.JoinRequest, context: grpc.ServicerContext
    ) -> star_pb2.RunConfig:
        wid = request.worker_id
        if wid >= self.settings.n_workers:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT,
                          f"worker_id {wid} >= n_workers {self.settings.n_workers}")  # fmt: skip
        with self._cond:
            self.joined.add(wid)
        log.info("worker %d joined (%d/%d)", wid, len(self.joined), self.settings.n_workers)
        return self.settings.to_proto()

    def Exchange(
        self, request: star_pb2.Update, context: grpc.ServicerContext
    ) -> star_pb2.Consensus:
        n = self.settings.n_workers
        wid, k = request.worker_id, request.round
        if wid >= n:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, f"worker_id {wid} >= n_workers {n}")
        try:
            w = from_bytes(request.w, self.settings.dim)
        except ValueError as e:
            context.abort(grpc.StatusCode.INVALID_ARGUMENT, str(e))

        with self._cond:
            if self.failed:
                context.abort(grpc.StatusCode.ABORTED, self.failed)
            if k != self._round:
                msg = f"worker {wid} sent round {k}, coordinator is at round {self._round}"
                context.abort(grpc.StatusCode.FAILED_PRECONDITION, msg)
            if wid in self._pending:
                context.abort(
                    grpc.StatusCode.ALREADY_EXISTS, f"worker {wid} already sent round {k}"
                )

            now = time.perf_counter()
            if self.t_first_update is None:
                self.t_first_update = now
            self._pending[wid] = w
            self._arrived[wid] = now

            if len(self._pending) == n:  # last one in: close the round, wake the others
                self._close_round(k)
            else:  # wait until the round is closed (or the run fails)
                limit = self.join_timeout_s if k == 0 else self.timeout_s
                closed = self._cond.wait_for(
                    lambda: self._round > k or self.failed is not None, timeout=limit
                )
                if not closed:
                    missing = sorted(set(range(n)) - set(self._pending))
                    self.failed = f"round {k}: no update from worker(s) {missing} in {limit:g} s"
                    log.error(self.failed)
                    self.done.set()
                    self._cond.notify_all()
                if self.failed:
                    context.abort(grpc.StatusCode.ABORTED, self.failed)
            z = self.z_history[k + 1]
        return star_pb2.Consensus(round=k, z=to_bytes(z))

    # --------------------------------------------------------------- internals
    def _close_round(self, k: int) -> None:
        """Called with the lock held, by the call that brought the last w_i."""
        n = self.settings.n_workers
        t0 = time.perf_counter()
        z = z_step([self._pending[i] for i in range(n)], self.z_div)  # fixed order 0..N-1
        t1 = time.perf_counter()
        order = sorted(self._arrived, key=self._arrived.__getitem__)
        spread_ms = (self._arrived[order[-1]] - self._arrived[order[0]]) * 1e3
        self.round_log.append(
            {"round": k,
             "first_to_last_ms": f"{spread_ms:.4f}",
             "last_worker": order[-1],
             "arrival_order": " ".join(map(str, order)),
             "z_step_us": f"{(t1 - t0) * 1e6:.2f}"}
        )  # fmt: skip
        self.z_history.append(z)
        self._pending = {}
        self._arrived = {}
        self._round = k + 1
        self.t_last_close = t1
        if self._round % 50 == 0 or self._round == self.settings.rounds:
            log.info("round %d/%d closed", self._round, self.settings.rounds)
        if self._round == self.settings.rounds:
            self.done.set()
        self._cond.notify_all()

    # ------------------------------------------------------------------ output
    def save(self, out_root: Path) -> Path:
        """Write z_history.npy, rounds.csv and meta.json to a run folder."""
        host = "".join(c if c.isalnum() or c in "-_" else "-" for c in platform.node())
        out = out_root / f"{self.settings.run_id}_{host}_star-coordinator"
        out.mkdir(parents=True, exist_ok=False)
        with self._cond:
            np.save(out / "z_history.npy", np.array(self.z_history))
            if self.round_log:
                with (out / "rounds.csv").open("w", newline="", encoding="utf-8") as fh:
                    w = csv.DictWriter(fh, fieldnames=list(self.round_log[0]), lineterminator="\n")
                    w.writeheader()
                    w.writerows(self.round_log)
            wall = (self.t_last_close - self.t_first_update
                    if self.t_last_close and self.t_first_update else None)  # fmt: skip
            meta = {
                "step": "2.2 star coordinator",
                "settings": self.settings.__dict__,
                "status": "failed" if self.failed else
                          ("complete" if self._round == self.settings.rounds else "interrupted"),
                "error": self.failed,
                "rounds_closed": self._round,
                "seconds_first_update_to_last_round": wall,
                "timeout_s": self.timeout_s,
                **machine_info(),
            }  # fmt: skip
        (out / "meta.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8",
                                       newline="\n")  # fmt: skip
        return out


def start_coordinator(
    settings: RunSettings,
    lam: np.ndarray,
    host: str = "0.0.0.0",
    port: int = DEFAULT_STAR_PORT,
    timeout_s: float = 60.0,
    join_timeout_s: float = 600.0,
) -> tuple[grpc.Server, int, StarCoordinator]:
    """Start the server in background threads. ``port=0`` lets the OS pick (tests)."""
    servicer = StarCoordinator(settings, lam, timeout_s, join_timeout_s)
    server = grpc.server(
        futures.ThreadPoolExecutor(max_workers=settings.n_workers + 2),  # see module docstring
        options=message_size_options(),
    )
    star_pb2_grpc.add_StarServicer_to_server(servicer, server)
    bound = server.add_insecure_port(f"{host}:{port}")  # plain TCP, no TLS on the testbed
    if bound == 0:
        raise RuntimeError(f"could not bind {host}:{port} (port in use?)")
    server.start()
    return server, bound, servicer


def wait_and_stop(server: grpc.Server, servicer: StarCoordinator,
                  on_tick: Callable[[], None] | None = None) -> None:  # fmt: skip
    """Block until the run ends, then let in-flight replies finish and stop the server."""
    while not servicer.done.wait(timeout=1.0):
        if on_tick:
            on_tick()
    server.stop(grace=5.0).wait()  # up to 5 s for the last replies to reach the workers


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Phase 2.2 star coordinator (gRPC server)")
    ap.add_argument("--n-workers", type=int, required=True)
    ap.add_argument("--rho", type=float, default=3.0)
    ap.add_argument("--relax", type=float, default=1.0)
    ap.add_argument("--rounds", type=int, default=300)
    ap.add_argument("--split", choices=["contiguous", "shuffled"], default="contiguous")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--host", default="0.0.0.0", help="interface to listen on (0.0.0.0 = all)")
    ap.add_argument("--port", type=int, default=DEFAULT_STAR_PORT)
    ap.add_argument("--timeout", type=float, default=60.0, help="seconds to wait for a worker")
    ap.add_argument("--join-timeout", type=float, default=600.0, help="same, for round 0")
    ap.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    ap.add_argument("--out", type=Path, default=OUT_ROOT)
    args = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    lam = load_lambda(args.data_dir)
    settings = RunSettings(
        n_workers=args.n_workers, rho=args.rho, relax=args.relax, rounds=args.rounds,
        split=args.split, seed=args.seed, dim=int(lam.size),
        run_id=f"{datetime.now():%Y-%m-%d_%H%M%S}",
    )  # fmt: skip
    server, port, servicer = start_coordinator(
        settings, lam, args.host, args.port, args.timeout, args.join_timeout
    )
    log.info("run %s: listening on port %d, waiting for %d worker(s)",
             settings.run_id, port, settings.n_workers)  # fmt: skip
    try:
        wait_and_stop(server, servicer)
    except KeyboardInterrupt:
        log.warning("interrupted, saving what was collected")
        server.stop(grace=None)
    out = servicer.save(args.out)
    log.info("wrote %s", out)
    return 1 if servicer.failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
