"""Step 2.1: consensus ADMM over N nodes, simulated in one process.

The rows of A are split across N nodes. Node i keeps (A_i, b_i) private and its own copy
x_i of the variable; a coordinator holds the global z. The problem becomes

    minimize  sum_i 1/2 ||A_i x_i - b_i||^2 + 1/2 z' W z    subject to  x_i = z  for all i

Augmented Lagrangian, one dual mu_i per node:

    L = sum_i [ 1/2||A_i x_i - b_i||^2 + mu_i'(x_i - z) + rho/2 ||x_i - z||^2 ] + 1/2 z'Wz

One iteration (each line sets one block's gradient to zero):

    node i       (A_i'A_i + rho I) x_i = A_i'b_i + rho z - mu_i          (local, parallel)
    coordinator  (W + N rho I) z = sum_i (rho x_i + mu_i)                (elementwise)
    node i       mu_i <- mu_i + relax * rho * (x_i - z)

With N = 1 these are exactly the three lines of reference.admm (step 2.0).

Messages per round (the shape step 2.2 will run over gRPC):
    coordinator -> node i : z            (p float64 = 16 KB)
    node i -> coordinator : w_i = rho x_i + mu_i   (16 KB)
Node i first applies its dual step with the new z, then its local step, then replies.
The raw data (A_i, b_i) never leaves the node.

Local solve: Woodbury
---------------------
A_i has m_i << p rows, so A_i'A_i has rank <= m_i and

    (rho I + A_i'A_i)^-1 = (1/rho) [ I - A_i' (rho I + A_i A_i')^-1 A_i ]

which needs only the m_i x m_i matrix rho I + A_i A_i'. Per iteration: two products with
A_i (~2 m_i p flops) and an m_i x m_i solve, instead of a p x p system.

``local_solve="dense_inv"`` instead mirrors step 2.0 operation for operation (explicit
p x p inverse); with N = 1 it reproduces reference.admm bit for bit.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

import numpy as np

from edge_fl.distopt.problem import RidgeProblem

LocalSolve = Literal["woodbury", "dense_inv"]
Split = Literal["contiguous", "shuffled"]


# --------------------------------------------------------------------------- split
def split_rows(m: int, n_nodes: int, how: Split = "contiguous", seed: int = 0) -> list[np.ndarray]:
    """Row indices for each node: as equal in size as possible, in a fixed order.

    ``contiguous`` keeps the file order. The labels b are in blocks, so this gives nodes
    different label mixes (a mild non-IID split). ``shuffled`` permutes rows first
    (seeded, so reproducible), giving each node a similar mix.
    """
    if not 1 <= n_nodes <= m:
        raise ValueError(f"n_nodes must be in 1..{m}, got {n_nodes}")
    rows = np.arange(m)
    if how == "shuffled":
        rows = np.random.default_rng(seed).permutation(m)
    elif how != "contiguous":
        raise ValueError(f"unknown split {how!r}")
    return [np.sort(part) for part in np.array_split(rows, n_nodes)]


# --------------------------------------------------------------------------- node
class Node:
    """One worker: private data (A_i, b_i), local copy x_i, dual mu_i.

    ``step(z)`` is the whole per-round job of a node, and is what 2.2 calls over gRPC.
    """

    def __init__(
        self, A_i: np.ndarray, b_i: np.ndarray, rho: float, relax: float, local_solve: LocalSolve
    ) -> None:
        self.A = A_i
        self.rho = rho
        self.relax = relax
        self.local_solve = local_solve
        p = A_i.shape[1]
        self.x = np.zeros(p)
        self.mu = np.zeros(p)
        self.rounds = 0
        self.Atb = A_i.T @ b_i  # fixed right-hand-side part, computed once
        if local_solve == "woodbury":
            K = A_i @ A_i.T  # (m_i, m_i)
            K[np.diag_indices_from(K)] += rho
            self.K = K  # rho I + A_i A_i'
        elif local_solve == "dense_inv":
            H = A_i.T @ A_i
            H[np.diag_indices_from(H)] += rho
            self.H_inv = np.linalg.inv(H)  # as in 2.0 / Giulio's MATLAB
        else:
            raise ValueError(f"unknown local_solve {local_solve!r}")

    def solve(self, v: np.ndarray) -> np.ndarray:
        """Return (A_i'A_i + rho I)^-1 v."""
        if self.local_solve == "dense_inv":
            return self.H_inv @ v
        return (v - self.A.T @ np.linalg.solve(self.K, self.A @ v)) / self.rho

    def update_dual(self, z: np.ndarray) -> None:
        """mu_i <- mu_i + relax * rho * (x_i - z), with the coordinator's new z."""
        self.mu = self.mu + self.relax * self.rho * (self.x - z)

    def step(self, z: np.ndarray) -> np.ndarray:
        """One round: dual step (skipped in round 0), local solve, reply w_i = rho x_i + mu_i."""
        if self.rounds > 0:
            self.update_dual(z)
        self.x = self.solve(self.Atb + self.rho * z - self.mu)
        self.rounds += 1
        return self.rho * self.x + self.mu


# ------------------------------------------------------------------- coordinator
def z_divisor(lam: np.ndarray, n_nodes: int, rho: float) -> np.ndarray:
    """Diagonal of (W + N rho I): the z-step divides by it elementwise."""
    return lam + n_nodes * rho


def z_step(replies: list[np.ndarray], z_div: np.ndarray) -> np.ndarray:
    """The coordinator's update: z = sum_i w_i / (lambda + N rho).

    ``replies`` must be in worker order 0..N-1. Floating-point addition is not
    associative, so a different order can change the last bits; a fixed order makes
    the result reproducible. The simulator and the gRPC coordinator both call this
    function, so they run exactly the same operations.
    """
    total = np.zeros_like(z_div)
    for w in replies:
        total += w
    return total / z_div


# ---------------------------------------------------------------------- simulator
@dataclass
class ConsensusTrace:
    """Iterates of one run. Row 0 is the zero start, row k the state after iteration k."""

    z: np.ndarray  # (iters + 1, p)
    x: np.ndarray  # (iters + 1, N, p); empty (0, N, p) when keep_local=False
    mu: np.ndarray  # (iters + 1, N, p); empty (0, N, p) when keep_local=False
    splits: list[np.ndarray] = field(default_factory=list)

    @property
    def iters(self) -> int:
        return int(self.z.shape[0] - 1)


def consensus_admm(
    prob: RidgeProblem,
    n_nodes: int,
    rho: float,
    iters: int,
    relax: float = 1.0,
    split: Split = "contiguous",
    local_solve: LocalSolve = "woodbury",
    seed: int = 0,
    keep_local: bool = True,
) -> ConsensusTrace:
    """Run consensus ADMM with ``n_nodes`` simulated nodes, all in this process.

    Aggregation sums the nodes' replies in node order 0..N-1 every round (fixed order,
    so the floating-point result does not depend on which reply arrives first).

    ``keep_local=False`` stores only z: the per-node x_i and mu_i of every round cost
    (iters + 1) * N * p * 8 bytes each (288 MB for 3000 rounds, N = 6), too much for
    long sweeps or a 2-4 GB board. The iterates themselves are unchanged.
    """
    splits = split_rows(prob.m, n_nodes, split, seed)
    nodes = [Node(prob.A[r], prob.b[r], rho, relax, local_solve) for r in splits]
    p = prob.p
    z = np.zeros((iters + 1, p))
    rows_kept = iters + 1 if keep_local else 0
    x = np.zeros((rows_kept, n_nodes, p))
    mu = np.zeros((rows_kept, n_nodes, p))
    z_div = z_divisor(prob.lam, n_nodes, rho)

    for k in range(iters):
        replies = [node.step(z[k]) for node in nodes]  # "send z, receive w_i"
        z[k + 1] = z_step(replies, z_div)
        if not keep_local:
            continue
        for i, node in enumerate(nodes):
            x[k + 1, i] = node.x
            # mu after iteration k+1 needs z[k+1]; the node applies it at the start of
            # the next round, so compute the same value here for the trace.
            mu[k + 1, i] = node.mu + node.relax * node.rho * (node.x - z[k + 1])

    return ConsensusTrace(z=z, x=x, mu=mu, splits=splits)


# ------------------------------------------------------------------------ metrics
def consensus_objective_curve(prob: RidgeProblem, trace: ConsensusTrace) -> np.ndarray:
    """f_k = sum_i 1/2||A_i x_i,k - b_i||^2 + 1/2 z_k'W z_k.

    Same as problem.objective_curve when N = 1 (Giulio's pairing: data term at the local
    copies, regularizer at z).
    """
    out = np.empty(trace.iters + 1)
    for k in range(trace.iters + 1):
        data = 0.0
        for i, rows in enumerate(trace.splits):
            r = prob.A[rows] @ trace.x[k, i] - prob.b[rows]
            data += 0.5 * float(r @ r)
        zk = trace.z[k]
        out[k] = data + 0.5 * float(zk @ (prob.lam * zk))
    return out


def consensus_residual(trace: ConsensusTrace) -> np.ndarray:
    """sqrt(sum_i ||x_i,k - z_k||^2): how far the nodes are from agreeing with z."""
    diff = trace.x - trace.z[:, None, :]
    return np.sqrt(np.sum(diff * diff, axis=(1, 2)))
