"""Phase 2.2: star coordinator + workers over real gRPC on 127.0.0.1.

Each test starts the real coordinator server (free port) and real StarWorkers in threads.
A small random ridge problem is written to temporary files, so this runs in CI too.
"""

import threading
from pathlib import Path

import grpc
import numpy as np
import pytest

from edge_fl.distopt.consensus import consensus_admm
from edge_fl.distopt.problem import RidgeProblem, load_ridge
from edge_fl.distopt.protos import star_pb2, star_pb2_grpc
from edge_fl.distopt.star_common import RunSettings, from_bytes, to_bytes
from edge_fl.distopt.star_coordinator import StarCoordinator, start_coordinator
from edge_fl.distopt.star_worker import StarWorker


@pytest.fixture
def data_dir(tmp_path: Path) -> Path:
    """A 15 x 40 ridge problem saved like data/reg (comma CSV, whitespace lambda)."""
    rng = np.random.default_rng(0)
    d = tmp_path / "reg"
    d.mkdir()
    np.savetxt(d / "A.csv", rng.choice([-2.0, 0.0, 2.0], size=(15, 40)), delimiter=",")
    np.savetxt(d / "b.csv", rng.choice([-1.0, 1.0], size=15))
    np.savetxt(d / "lambda.txt", np.linspace(3.7, 0.84, 40)[None, :], delimiter=" \t")
    return d


def settings(n: int, rounds: int = 40) -> RunSettings:
    return RunSettings(n_workers=n, rho=3.0, relax=1.0, rounds=rounds, split="contiguous",
                       seed=0, dim=40, run_id="test")  # fmt: skip


def run_star(
    prob: RidgeProblem, data_dir: Path, s: RunSettings, worker_ids: list[int], **timeouts: float
) -> tuple[StarCoordinator, list[StarWorker]]:
    server, port, coord = start_coordinator(s, prob.lam, host="127.0.0.1", port=0, **timeouts)
    workers = [StarWorker(i, f"127.0.0.1:{port}", data_dir) for i in worker_ids]
    threads = [threading.Thread(target=w.run) for w in workers]
    try:
        for t in threads:
            t.start()
        for t in threads:
            t.join(timeout=60)
    finally:
        server.stop(grace=None)
    return coord, workers


@pytest.mark.parametrize("n", [1, 3])
def test_star_over_grpc_is_bit_identical_to_simulator(data_dir: Path, n: int) -> None:
    prob = load_ridge(data_dir)
    s = settings(n)
    coord, workers = run_star(prob, data_dir, s, list(range(n)))
    sim = consensus_admm(prob, n, s.rho, s.rounds, s.relax, keep_local=False).z
    assert coord.failed is None
    assert np.array_equal(np.array(coord.z_history), sim)
    for w in workers:
        assert w.error is None
        assert np.array_equal(np.array(w.z_history), sim)


def test_missing_worker_times_out_for_everyone(data_dir: Path, tmp_path: Path) -> None:
    prob = load_ridge(data_dir)
    coord, (w0,) = run_star(prob, data_dir, settings(2), [0], timeout_s=0.5, join_timeout_s=0.5)
    assert coord.failed and "worker(s) [1]" in coord.failed
    assert w0.error and w0.error.startswith("ABORTED")
    assert "failed" in (coord.save(tmp_path) / "meta.json").read_text(encoding="utf-8")


def test_wrong_round_is_rejected(data_dir: Path) -> None:
    prob = load_ridge(data_dir)
    server, port, _ = start_coordinator(settings(2), prob.lam, host="127.0.0.1", port=0)
    try:
        stub = star_pb2_grpc.StarStub(grpc.insecure_channel(f"127.0.0.1:{port}"))
        with pytest.raises(grpc.RpcError) as err:
            stub.Exchange(star_pb2.Update(worker_id=0, round=5, w=to_bytes(np.zeros(40))))
        assert err.value.code() == grpc.StatusCode.FAILED_PRECONDITION
    finally:
        server.stop(grace=None)


def test_truncated_vector_is_rejected() -> None:
    assert np.array_equal(from_bytes(to_bytes(np.arange(3.0)), 3), np.arange(3.0))
    with pytest.raises(ValueError, match="expected 24 bytes"):
        from_bytes(b"\x00" * 23, 3)


def test_save_writes_run_folders(data_dir: Path, tmp_path: Path) -> None:
    prob = load_ridge(data_dir)
    coord, (w0,) = run_star(prob, data_dir, settings(1, rounds=5), [0])
    for folder in (coord.save(tmp_path), w0.save(tmp_path)):
        assert {p.name for p in folder.iterdir()} == {"z_history.npy", "rounds.csv", "meta.json"}
        assert '"status": "complete"' in (folder / "meta.json").read_text(encoding="utf-8")
        assert np.load(folder / "z_history.npy").shape == (6, 40)
