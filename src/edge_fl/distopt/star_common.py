"""Phase 2.2: pieces shared by the star coordinator and the star workers.

- ``RunSettings``: the run's settings. The coordinator owns them and sends them to each
  worker at Join, so every process uses exactly the same values.
- ``to_bytes`` / ``from_bytes``: vectors travel as their raw float64 memory, so the
  receiver gets bit-identical numbers (needed for the bit-for-bit check vs the simulator).
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from edge_fl.distopt.protos import star_pb2

DEFAULT_STAR_PORT = 50061  # Phase 1 echo server uses 50051, so both can run side by side
F64 = np.dtype("<f8")  # little-endian float64: the byte order of every board (x86_64, arm64)


def to_bytes(v: np.ndarray) -> bytes:
    """Raw little-endian float64 bytes of ``v`` (8 bytes per value)."""
    return np.ascontiguousarray(v, dtype=F64).tobytes()


def from_bytes(data: bytes, dim: int) -> np.ndarray:
    """Inverse of ``to_bytes``; checks the length so a truncated message cannot slip by."""
    if len(data) != dim * F64.itemsize:
        raise ValueError(f"expected {dim * F64.itemsize} bytes ({dim} float64), got {len(data)}")
    return np.frombuffer(data, dtype=F64).copy()  # copy: frombuffer gives a read-only view


@dataclass(frozen=True)
class RunSettings:
    """Everything a worker needs to know about the run (mirrors ``RunConfig``)."""

    n_workers: int
    rho: float
    relax: float
    rounds: int
    split: str
    seed: int
    dim: int
    run_id: str

    def to_proto(self) -> star_pb2.RunConfig:
        return star_pb2.RunConfig(
            n_workers=self.n_workers, rho=self.rho, relax=self.relax, rounds=self.rounds,
            split=self.split, seed=self.seed, dim=self.dim, run_id=self.run_id,
        )  # fmt: skip

    @classmethod
    def from_proto(cls, msg: star_pb2.RunConfig) -> RunSettings:
        return cls(
            n_workers=msg.n_workers, rho=msg.rho, relax=msg.relax, rounds=msg.rounds,
            split=msg.split, seed=msg.seed, dim=msg.dim, run_id=msg.run_id,
        )  # fmt: skip
