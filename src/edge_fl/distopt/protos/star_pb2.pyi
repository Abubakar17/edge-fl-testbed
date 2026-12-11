from google.protobuf import descriptor as _descriptor
from google.protobuf import message as _message
from typing import ClassVar as _ClassVar, Optional as _Optional

DESCRIPTOR: _descriptor.FileDescriptor

class JoinRequest(_message.Message):
    __slots__ = ("worker_id",)
    WORKER_ID_FIELD_NUMBER: _ClassVar[int]
    worker_id: int
    def __init__(self, worker_id: _Optional[int] = ...) -> None: ...

class RunConfig(_message.Message):
    __slots__ = ("n_workers", "rho", "relax", "rounds", "split", "seed", "dim", "run_id")
    N_WORKERS_FIELD_NUMBER: _ClassVar[int]
    RHO_FIELD_NUMBER: _ClassVar[int]
    RELAX_FIELD_NUMBER: _ClassVar[int]
    ROUNDS_FIELD_NUMBER: _ClassVar[int]
    SPLIT_FIELD_NUMBER: _ClassVar[int]
    SEED_FIELD_NUMBER: _ClassVar[int]
    DIM_FIELD_NUMBER: _ClassVar[int]
    RUN_ID_FIELD_NUMBER: _ClassVar[int]
    n_workers: int
    rho: float
    relax: float
    rounds: int
    split: str
    seed: int
    dim: int
    run_id: str
    def __init__(self, n_workers: _Optional[int] = ..., rho: _Optional[float] = ..., relax: _Optional[float] = ..., rounds: _Optional[int] = ..., split: _Optional[str] = ..., seed: _Optional[int] = ..., dim: _Optional[int] = ..., run_id: _Optional[str] = ...) -> None: ...

class Update(_message.Message):
    __slots__ = ("worker_id", "round", "w")
    WORKER_ID_FIELD_NUMBER: _ClassVar[int]
    ROUND_FIELD_NUMBER: _ClassVar[int]
    W_FIELD_NUMBER: _ClassVar[int]
    worker_id: int
    round: int
    w: bytes
    def __init__(self, worker_id: _Optional[int] = ..., round: _Optional[int] = ..., w: _Optional[bytes] = ...) -> None: ...

class Consensus(_message.Message):
    __slots__ = ("round", "z")
    ROUND_FIELD_NUMBER: _ClassVar[int]
    Z_FIELD_NUMBER: _ClassVar[int]
    round: int
    z: bytes
    def __init__(self, round: _Optional[int] = ..., z: _Optional[bytes] = ...) -> None: ...
