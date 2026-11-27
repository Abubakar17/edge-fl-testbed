"""Phase 2.1: consensus ADMM simulator (split, Woodbury node solve, N = 1 identity, N >= 2).

Small random problem: always runs (CI). Colon-cancer data: local runs only (data/ is
gitignored), locks in the 2026-11-27 laptop numbers.
"""

import numpy as np
import pytest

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
    load_ridge,
    objective_curve,
    relative_error,
)
from edge_fl.distopt.reference import admm, closed_form


@pytest.fixture
def small() -> RidgeProblem:
    rng = np.random.default_rng(0)
    return RidgeProblem(
        A=rng.choice([-2.0, 0.0, 2.0], size=(15, 40)),
        b=rng.choice([-1.0, 1.0], size=15),
        lam=np.linspace(3.7, 0.84, 40),
    )


# -------------------------------------------------------------------------- split
@pytest.mark.parametrize("how", ["contiguous", "shuffled"])
@pytest.mark.parametrize("n", [1, 2, 4, 7])
def test_split_is_a_balanced_partition(how: str, n: int) -> None:
    parts = split_rows(62, n, how)  # type: ignore[arg-type]
    assert len(parts) == n
    assert sorted(np.concatenate(parts).tolist()) == list(range(62))  # each row once
    sizes = [len(p) for p in parts]
    assert max(sizes) - min(sizes) <= 1


def test_contiguous_split_keeps_file_order() -> None:
    assert [p.tolist() for p in split_rows(5, 2)] == [[0, 1, 2], [3, 4]]


def test_shuffled_split_is_reproducible() -> None:
    a = split_rows(62, 3, "shuffled", seed=1)
    b = split_rows(62, 3, "shuffled", seed=1)
    c = split_rows(62, 3, "shuffled", seed=2)
    assert all(np.array_equal(x, y) for x, y in zip(a, b, strict=True))
    assert not all(np.array_equal(x, y) for x, y in zip(a, c, strict=True))


def test_split_rejects_bad_n() -> None:
    with pytest.raises(ValueError):
        split_rows(5, 0)
    with pytest.raises(ValueError):
        split_rows(5, 6)


# ---------------------------------------------------------------------- node solve
def test_woodbury_solve_matches_dense(small: RidgeProblem) -> None:
    rho = 0.8
    node = Node(small.A[:6], small.b[:6], rho, 1.0, "woodbury")
    v = np.random.default_rng(3).standard_normal(small.p)
    H = small.A[:6].T @ small.A[:6] + rho * np.eye(small.p)
    np.testing.assert_allclose(node.solve(v), np.linalg.solve(H, v), rtol=1e-12, atol=1e-14)


# ----------------------------------------------------------------- whole algorithm
@pytest.mark.parametrize("relax", [1.0, 1.618])
def test_one_node_dense_is_bit_identical_to_reference(small: RidgeProblem, relax: float) -> None:
    ref = admm(small, rho=0.8, iters=30, relax=relax)
    tr = consensus_admm(small, 1, rho=0.8, iters=30, relax=relax, local_solve="dense_inv")
    assert np.array_equal(tr.z, ref.z)
    assert np.array_equal(tr.x[:, 0], ref.x)
    assert np.array_equal(tr.mu[:, 0], ref.mu)


def test_one_node_objective_matches_reference(small: RidgeProblem) -> None:
    ref = admm(small, rho=0.8, iters=10)
    tr = consensus_admm(small, 1, rho=0.8, iters=10, local_solve="dense_inv")
    np.testing.assert_array_equal(consensus_objective_curve(small, tr), objective_curve(small, ref))


@pytest.mark.parametrize("split", ["contiguous", "shuffled"])
@pytest.mark.parametrize("n", [2, 3, 5])
def test_several_nodes_reach_optimum(small: RidgeProblem, split: str, n: int) -> None:
    x_star = closed_form(small)
    tr = consensus_admm(small, n, rho=3.0, iters=3000, split=split)  # type: ignore[arg-type]
    assert relative_error(tr.z[-1], x_star)[0] < 1e-8
    assert consensus_residual(tr)[-1] < 1e-8  # every node agrees with z


def test_keep_local_false_changes_nothing_but_memory(small: RidgeProblem) -> None:
    full = consensus_admm(small, 3, rho=3.0, iters=50)
    lean = consensus_admm(small, 3, rho=3.0, iters=50, keep_local=False)
    assert np.array_equal(full.z, lean.z)
    assert lean.x.shape == (0, 3, small.p)


# ------------------------------------------------- Giulio's data (local runs only)
needs_data = pytest.mark.skipif(
    not (DEFAULT_DATA_DIR / "A.csv").is_file(), reason="data/reg not present (gitignored)"
)


@pytest.fixture(scope="module")
def colon() -> RidgeProblem:
    return load_ridge()


@needs_data
def test_colon_one_node_bit_identical(colon: RidgeProblem) -> None:
    ref = admm(colon, rho=0.8, iters=80)
    tr = consensus_admm(colon, 1, rho=0.8, iters=80, local_solve="dense_inv")
    assert np.array_equal(tr.z, ref.z)


@needs_data
@pytest.mark.parametrize(("n", "expected"), [(2, 196), (6, 501)])
def test_colon_nodes_reach_optimum(colon: RidgeProblem, n: int, expected: int) -> None:
    """Measured 2026-11-27 (laptop), rho = 3, contiguous: < 1e-8 at round 196 (N=2), 501 (N=6)."""
    x_star = closed_form(colon)
    err = relative_error(consensus_admm(colon, n, rho=3.0, iters=700, keep_local=False).z, x_star)
    first = int(np.flatnonzero(err < 1e-8)[0])
    assert abs(first - expected) <= 0.03 * expected  # margin for another CPU/BLAS
