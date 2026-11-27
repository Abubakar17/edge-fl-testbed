"""Phase 2.0: closed-form optimum, centralized ADMM, and the measurement helpers.

Two groups:
- a small random ridge problem (always runs, including CI): properties that must hold
  for any data;
- Giulio's colon-cancer data (skipped when data/reg is absent, e.g. in CI, since data/
  is gitignored): locks in the 2026-11-27 reference numbers.
"""

from pathlib import Path

import numpy as np
import pytest

from edge_fl.distopt.problem import (
    DEFAULT_DATA_DIR,
    RidgeProblem,
    gap_percent,
    load_ridge,
    objective,
    objective_curve,
    optimality_residual,
    primal_residual,
    relative_error,
)
from edge_fl.distopt.reference import admm, closed_form


@pytest.fixture
def small() -> RidgeProblem:
    """Same shape of problem as Giulio's (fewer rows than columns), but 15 x 40."""
    rng = np.random.default_rng(0)
    return RidgeProblem(
        A=rng.choice([-2.0, 0.0, 2.0], size=(15, 40)),
        b=rng.choice([-1.0, 1.0], size=15),
        lam=np.linspace(3.7, 0.84, 40),  # decreasing by index, like lambda.txt
    )


# --------------------------------------------------------------------- closed form
def test_closed_form_zeroes_the_gradient(small: RidgeProblem) -> None:
    assert optimality_residual(small, closed_form(small)) < 1e-12


def test_closed_form_matches_dual_formula(small: RidgeProblem) -> None:
    # Independent route through the m x m system: x* = W^-1 A' (I + A W^-1 A')^-1 b.
    w_inv = 1.0 / small.lam
    k = np.eye(small.m) + (small.A * w_inv) @ small.A.T
    x_dual = w_inv * (small.A.T @ np.linalg.solve(k, small.b))
    np.testing.assert_allclose(closed_form(small), x_dual, rtol=1e-10, atol=1e-14)


def test_closed_form_is_the_minimum(small: RidgeProblem) -> None:
    x_star = closed_form(small)
    f_star = objective(small, x_star)
    rng = np.random.default_rng(1)
    for _ in range(20):
        assert objective(small, x_star + 1e-3 * rng.standard_normal(small.p)) > f_star


# --------------------------------------------------------------------------- ADMM
def test_admm_trace_layout(small: RidgeProblem) -> None:
    trace = admm(small, rho=0.8, iters=5)
    assert trace.iters == 5
    for arr in (trace.x, trace.z, trace.mu):
        assert arr.shape == (6, small.p)
        assert not arr[0].any()  # row 0 is the zero start


@pytest.mark.parametrize("relax", [1.0, 1.618])
def test_admm_reaches_optimum(small: RidgeProblem, relax: float) -> None:
    x_star = closed_form(small)
    trace = admm(small, rho=0.8, iters=400, relax=relax)
    assert relative_error(trace.x[-1], x_star)[0] < 1e-8
    assert primal_residual(trace)[-1] < 1e-8  # x and z agree
    gap = gap_percent(objective_curve(small, trace), objective(small, x_star))
    assert gap[-1] < 1e-8


# ------------------------------------------------------------------------ helpers
def test_gap_is_zero_at_optimum() -> None:
    assert gap_percent(np.array([2.0, 2.5]), 2.0).tolist() == [0.0, 25.0]


def test_objective_splits_data_and_regularizer(small: RidgeProblem) -> None:
    x = np.ones(small.p)
    z = np.zeros(small.p)
    r = small.A @ x - small.b
    assert objective(small, x, z) == pytest.approx(0.5 * r @ r)  # regularizer at z = 0
    assert objective(small, x) == pytest.approx(0.5 * r @ r + 0.5 * small.lam.sum())


def test_problem_rejects_bad_input(small: RidgeProblem) -> None:
    with pytest.raises(ValueError, match="lambda"):
        RidgeProblem(A=small.A, b=small.b, lam=np.zeros(small.p))
    with pytest.raises(ValueError, match="shape"):
        RidgeProblem(A=small.A, b=small.b[:-1], lam=small.lam)


def test_load_ridge_reads_comma_and_whitespace(tmp_path: Path) -> None:
    (tmp_path / "A.csv").write_text("1,0,2\n0,1,0\n")
    (tmp_path / "b.csv").write_text("1\n-1\n")
    (tmp_path / "lambda.txt").write_text("3.0e+00 \t2.0e+00 \t1.0e+00\n")
    prob = load_ridge(tmp_path)
    assert prob.A.shape == (2, 3)
    assert prob.b.tolist() == [1.0, -1.0]
    assert prob.lam.tolist() == [3.0, 2.0, 1.0]


def test_load_ridge_names_missing_files(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError, match=r"A\.csv"):
        load_ridge(tmp_path)


# ------------------------------------------------- Giulio's data (local runs only)
needs_data = pytest.mark.skipif(
    not (DEFAULT_DATA_DIR / "A.csv").is_file(), reason="data/reg not present (gitignored)"
)


@pytest.fixture(scope="module")
def colon() -> RidgeProblem:
    return load_ridge()


@needs_data
def test_colon_reference_optimum(colon: RidgeProblem) -> None:
    x_star = closed_form(colon)
    assert (colon.m, colon.p) == (62, 2000)
    assert optimality_residual(colon, x_star) < 1e-12
    assert objective(colon, x_star) == pytest.approx(0.0212358796291, rel=1e-10)


@needs_data
@pytest.mark.parametrize(("relax", "expected_k"), [(1.0, 37), (1.618, 22)])
def test_colon_admm_rho08(colon: RidgeProblem, relax: float, expected_k: int) -> None:
    """Measured 2026-11-27: rel. error < 1e-8 first at k = 37 (plain) and 22 (x1.618)."""
    x_star = closed_form(colon)
    err = relative_error(admm(colon, rho=0.8, iters=80, relax=relax).x, x_star)
    first = int(np.flatnonzero(err < 1e-8)[0])
    assert abs(first - expected_k) <= 2  # margin for a different BLAS
    assert err[-1] < 1e-9
