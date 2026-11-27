"""Run bookkeeping shared by the Phase 2 scripts: output folder naming and machine info.

Every run records where it ran, because results differ between machines in the last
digits (2026-11-27: laptop and H3+ with the same NumPy and OpenBLAS build agree on f*
bit for bit, but ADMM iterates differ by ~1e-11, as OpenBLAS picks kernels per CPU).
"""

from __future__ import annotations

import os
import platform
import sys
from datetime import datetime
from pathlib import Path

import numpy as np


def blas_name() -> str:
    """Which BLAS NumPy is linked against (rounding and speed differ between them)."""
    try:
        cfg = np.show_config(mode="dicts")  # type: ignore[call-arg]
        return str(cfg["Build Dependencies"]["blas"]["name"])
    except Exception:
        return "unknown"


def machine_info() -> dict[str, object]:
    """Host, CPU architecture, core count, Python/NumPy/BLAS, and BLAS thread settings."""
    return {
        "host": platform.node(),
        "machine": platform.machine(),
        "cpu_count": os.cpu_count(),
        "python": sys.version.split()[0],
        "numpy": np.__version__,
        "blas": blas_name(),
        "blas_threads_env": {
            k: os.environ[k]
            for k in ("OPENBLAS_NUM_THREADS", "OMP_NUM_THREADS", "MKL_NUM_THREADS")
            if k in os.environ
        },
    }


def new_run_dir(root: Path, kind: str) -> Path:
    """Create ``<root>/<YYYY-mm-dd_HHMMSS>_<host>_<kind>`` (never reuses a folder)."""
    host = "".join(c if c.isalnum() or c in "-_" else "-" for c in platform.node()) or "host"
    out = root / f"{datetime.now():%Y-%m-%d_%H%M%S}_{host}_{kind}"
    out.mkdir(parents=True, exist_ok=False)
    return out
