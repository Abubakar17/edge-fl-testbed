"""Phase 2: distributed optimization, written from scratch in NumPy.

Validation case: Giulio's weighted ridge problem, whose exact optimum is known in
closed form, so every distributed run can be measured against it.

Contents
--------
- ``problem.py``    Data loading, objective, and convergence metrics (gap [%],
                    relative error to x*, primal residual).
- ``reference.py``  Step 2.0: closed-form x* and centralized two-block ADMM
                    (NumPy port of Giulio's MATLAB script).

Planned: consensus ADMM over N nodes with Woodbury local solves (2.1), the same over
gRPC (2.2), and optionally decentralized gradient descent (2.5).
Status and results: experiments/02_distributed_optimization/README.md.
"""
