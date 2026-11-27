"""Step 2.0 reference solvers: closed-form optimum and a NumPy port of Giulio's ADMM.

Problem (see problem.py):   minimize 1/2 ||A x - b||^2 + 1/2 x' W x,   W = diag(prob.lam)

Measured on the colon-cancer data (laptop, 2026-11-27)
------------------------------------------------------
- closed_form: gradient residual 6.7e-16; f* = 0.0212358796; agrees with an independent
  62 x 62 dual solve to 1.9e-12. cond(A'A + W) = 1.4e5.
- admm, rho = 0.8: relative error < 1e-8 after 37 iterations (22 with relax = 1.618).
  It then stalls at 9.9e-11: that floor is the explicit inv(A'A + rho I), kept on
  purpose to mirror the MATLAB script. Solving exactly each iteration reaches 2.8e-12.
- The gap curve is not monotone, for two harmless reasons: early on f_k < f*
  (f_k mixes x_k and z_k, which differ), so |f_k - f*| dips where it crosses f*; and
  below ~1e-11 % it is rounding noise.

Numerical notes (NumPy vs MATLAB)
---------------------------------
- ``W`` is diagonal: never build ``np.diag(prob.lam)``; ``prob.lam * v`` is the same
  product elementwise, and (W + rho I) z = v is an elementwise division.
- Expect agreement with MATLAB to ~1e-10 relative, not bit for bit: different BLAS
  libraries round differently.
"""

from __future__ import annotations

import numpy as np

from edge_fl.distopt.problem import AdmmTrace, RidgeProblem


def closed_form(prob: RidgeProblem) -> np.ndarray:
    """Return the exact minimizer x* (shape ``(p,)``).

    Giulio's script gets x* from quadprog through YALMIP; the closed form below gives
    the same point, to machine precision, without an iterative solver.

    Done when: ``optimality_residual(prob, x_star) < 1e-10`` (the gradient is ~0).

    Derivation: grad f(x) = A'(A x - b) + W x = 0   =>   (A'A + W) x* = A'b.
    A'A is only positive semi-definite (rank <= 62 < 2000), but W has every
    lambda > 0, so A'A + W is positive definite: invertible, unique x*.
    """
    H = prob.A.T @ prob.A  # (p, p) Hessian of the data term
    H[np.diag_indices_from(H)] += prob.lam  # + W, without building diag(lambda)
    return np.linalg.solve(H, prob.A.T @ prob.b)  # solve, never inv(): cheaper, more accurate


def admm(prob: RidgeProblem, rho: float, iters: int, relax: float = 1.0) -> AdmmTrace:
    """Run Giulio's two-block ADMM for ``iters`` iterations from x = z = mu = 0.

    Splitting: the data term goes on x, the regularizer on z, constraint x = z, with
    (unscaled) dual variable mu. One iteration, in Giulio's MATLAB:

        x(:,k+1)  = inv(A'A + rho I) * (A'b + rho z(:,k) - mu(:,k));
        z(:,k+1)  = inv(W + rho I)   * (rho x(:,k+1) + mu(:,k));
        mu(:,k+1) = mu(:,k) + relax * rho * (x(:,k+1) - z(:,k+1));

    ``relax = 1.0`` is plain ADMM; ``relax = 1.618`` is his "gen ADMM" (a larger dual
    step; the golden ratio is the classical upper limit for convergence of this form).
    Each line minimizes the augmented Lagrangian over one block (derivation below);
    step 2.1 builds the consensus version on the same derivation.

    Return an AdmmTrace whose arrays ``x``, ``z``, ``mu`` each have shape
    ``(iters + 1, p)``: row 0 is the zero start, row k the state after iteration k.

    Done when (checked by tests/test_distopt_reference.py):
      - rho = 0.8, 80 iterations: the gap curve decreases to well below 1 %;
      - with enough iterations, x_k reaches x* (relative error < 1e-8);
      - once Giulio sends his MATLAB values: same curve to ~1e-10 relative.

    Derivation, from the augmented Lagrangian
        L = 1/2||Ax - b||^2 + 1/2 z'Wz + mu'(x - z) + rho/2 ||x - z||^2:
      x-step  dL/dx = A'(Ax - b) + mu + rho(x - z) = 0  =>  (A'A + rho I) x = A'b + rho z - mu
      z-step  dL/dz = Wz - mu - rho(x - z) = 0          =>  (W + rho I) z = rho x + mu
      mu-step dual ascent on the constraint x - z = 0, step relax * rho.

    Implementation choice for 2.0: invert (A'A + rho I) ONCE before the loop, as the
    MATLAB script does, so each iteration is a matrix-vector product. Re-solving the
    2000 x 2000 system every iteration would cost ~8e9 flops each time, and NumPy alone
    cannot reuse a Cholesky factorization. cond(A'A + rho I) ~ 1.5e5, so the explicit
    inverse is accurate to ~1e-11: fine here. Step 2.1 replaces it with Woodbury.
    """
    p = prob.p
    x = np.zeros((iters + 1, p))
    z = np.zeros((iters + 1, p))
    mu = np.zeros((iters + 1, p))

    # Precomputed once: nothing here changes between iterations.
    AtA = prob.A.T @ prob.A
    AtA[np.diag_indices_from(AtA)] += rho
    x_inv = np.linalg.inv(AtA)  # inv(A'A + rho I), mirrors Giulio's `aa`
    Atb = prob.A.T @ prob.b
    z_div = prob.lam + rho  # diagonal of (W + rho I): the z-step is a division

    for k in range(iters):
        x[k + 1] = x_inv @ (Atb + rho * z[k] - mu[k])
        z[k + 1] = (rho * x[k + 1] + mu[k]) / z_div
        mu[k + 1] = mu[k] + relax * rho * (x[k + 1] - z[k + 1])

    return AdmmTrace(x=x, z=z, mu=mu)
