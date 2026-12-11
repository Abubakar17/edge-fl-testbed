"""Giulio's weighted ridge problem: data loading, objective, and convergence metrics.

This module is plumbing only: it defines *what* is being solved and *how progress is
measured*. The solvers (closed form, ADMM) live in ``reference.py``.

The problem
-----------
    minimize  f(x) = 1/2 ||A x - b||^2 + 1/2 x' W x,      W = diag(lambda)

- ``A``: 62 x 2000 (samples x features, colon-cancer gene expression, entries in {-2, 0, 2})
- ``b``: 62 labels in {-1, +1}
- ``lambda``: 2000 positive weights, applied **by column index** (as in Giulio's MATLAB
  ``W = diag(la)``), not sorted by |x| as in the paper. Open question for Giulio.

W is positive definite (every lambda > 0), so f is strongly convex and has exactly one
minimizer x*. That is what makes this a good validation case: every distributed run can
be measured against an exact optimum.

How progress is measured (same as the MATLAB figure)
----------------------------------------------------
ADMM splits the problem into x (data term) and z (regularizer), with x = z enforced only
at convergence. Giulio's script evaluates the objective at the *pair*:

    f_k = 1/2 ||A x_k - b||^2 + 1/2 z_k' W z_k

and plots ``gap_k = 100 * |f_k - f*| / f*`` [%] on a log axis for k = 1..T.

Note: f_k is not f(x_k), and because x_k != z_k before convergence, f_k can be *below* f*.
That is why the gap uses an absolute value.

The MATLAB code writes the data term in expanded form, ``x'A'Ax - 2b'Ax + b'b``. Here it
is computed as ``||Ax - b||^2``, which is the same number in exact arithmetic and more
accurate in floating point (no cancellation between large terms near the optimum).
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np

DEFAULT_DATA_DIR = Path(__file__).resolve().parents[3] / "data" / "reg"


@dataclass(frozen=True)
class RidgeProblem:
    """The data of the weighted ridge problem. All arrays are float64."""

    A: np.ndarray  # (m, p)
    b: np.ndarray  # (m,)
    lam: np.ndarray  # (p,)  diagonal of W

    @property
    def m(self) -> int:
        """Number of samples (rows of A)."""
        return int(self.A.shape[0])

    @property
    def p(self) -> int:
        """Number of features (columns of A), i.e. the length of x."""
        return int(self.A.shape[1])

    def __post_init__(self) -> None:
        if self.A.ndim != 2 or self.b.shape != (self.m,) or self.lam.shape != (self.p,):
            raise ValueError(
                f"shape mismatch: A {self.A.shape}, b {self.b.shape}, lambda {self.lam.shape}"
            )
        if not np.all(self.lam > 0):
            raise ValueError("every lambda must be > 0 (W positive definite)")


@dataclass
class AdmmTrace:
    """All iterates of one ADMM run, one row per iteration.

    Row 0 is the starting point (zeros, as in the MATLAB script); row k is the state
    after iteration k, so each array has shape (iters + 1, p). This matches MATLAB's
    ``x(:, k+1)`` column layout, transposed.
    """

    x: np.ndarray
    z: np.ndarray
    mu: np.ndarray

    @property
    def iters(self) -> int:
        return int(self.x.shape[0] - 1)


def _read_matrix(path: Path) -> np.ndarray:
    """Read a CSV/TXT numeric file the way MATLAB's ``load`` does (comma or whitespace)."""
    first = path.open(encoding="utf-8").readline()
    delimiter = "," if "," in first else None
    return np.loadtxt(path, delimiter=delimiter, dtype=np.float64)


def load_lambda(data_dir: Path = DEFAULT_DATA_DIR) -> np.ndarray:
    """Load only ``lambda.txt``: all the star coordinator needs (it never sees A or b)."""
    return _read_matrix(Path(data_dir) / "lambda.txt").reshape(-1)


def load_ridge(data_dir: Path = DEFAULT_DATA_DIR) -> RidgeProblem:
    """Load ``A.csv``, ``b.csv`` and ``lambda.txt`` from ``data_dir`` (``data/reg``)."""
    data_dir = Path(data_dir)
    missing = [n for n in ("A.csv", "b.csv", "lambda.txt") if not (data_dir / n).is_file()]
    if missing:
        raise FileNotFoundError(f"missing in {data_dir}: {', '.join(missing)}")
    return RidgeProblem(
        A=_read_matrix(data_dir / "A.csv"),
        b=_read_matrix(data_dir / "b.csv").reshape(-1),
        lam=_read_matrix(data_dir / "lambda.txt").reshape(-1),
    )


# --------------------------------------------------------------------------- metrics
def objective(prob: RidgeProblem, x: np.ndarray, z: np.ndarray | None = None) -> float:
    """``1/2 ||A x - b||^2 + 1/2 z' W z``. With ``z`` omitted, this is f(x)."""
    if z is None:
        z = x
    r = prob.A @ x - prob.b
    return float(0.5 * (r @ r) + 0.5 * (z @ (prob.lam * z)))


def gradient(prob: RidgeProblem, x: np.ndarray) -> np.ndarray:
    """∇f(x) = A'(A x - b) + W x. Zero exactly at the optimum x*."""
    return prob.A.T @ (prob.A @ x - prob.b) + prob.lam * x


def optimality_residual(prob: RidgeProblem, x: np.ndarray) -> float:
    """``||∇f(x)|| / ||A'b||``: relative size of the gradient, ~1e-15 for an exact x*."""
    return float(np.linalg.norm(gradient(prob, x)) / np.linalg.norm(prob.A.T @ prob.b))


def objective_curve(prob: RidgeProblem, trace: AdmmTrace) -> np.ndarray:
    """f_k at the ADMM pair (x_k, z_k), for k = 0..iters (MATLAB's ``obj_admm``)."""
    return np.array(
        [objective(prob, trace.x[k], trace.z[k]) for k in range(trace.iters + 1)],
        dtype=np.float64,
    )


def gap_percent(f: np.ndarray, f_star: float) -> np.ndarray:
    """``100 * |f - f*| / f*``: the y-axis of Giulio's figure."""
    return 100.0 * np.abs(np.asarray(f) - f_star) / f_star


def relative_error(xs: np.ndarray, x_star: np.ndarray) -> np.ndarray:
    """``||x_k - x*|| / ||x*||`` per row: distance to the optimum (Phase 2.1 target < 1e-8)."""
    return np.linalg.norm(np.atleast_2d(xs) - x_star, axis=1) / np.linalg.norm(x_star)


def primal_residual(trace: AdmmTrace) -> np.ndarray:
    """``||x_k - z_k||`` per iteration: how far ADMM is from satisfying x = z."""
    return np.linalg.norm(trace.x - trace.z, axis=1)
