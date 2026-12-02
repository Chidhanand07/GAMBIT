"""
Stockfish instance pool: get_engine / get_stockfish_instance /
release_stockfish_instance.

Scoring helpers moved to services/analysis.py and are re-exported here so
`from engine import analyze_move_cp` (tests, callers) keeps working.

Memory and crash safety (ADR 0016):
- every instance gets Threads=STOCKFISH_THREADS and Hash=STOCKFISH_HASH_MB;
- an instance whose use raised, or whose process died, is quit and replaced, never
  put back (a half-read UCI stream would poison the next request);
- requests (foreground) are served before full-game reviews (background): a review
  takes an instance only while no request is waiting for one;
- `shutdown_pool()` (FastAPI lifespan) quits every instance.
"""

import logging
import math
import queue as _queue
import threading
from collections import deque

from stockfish import Stockfish

from config import (
    ENGINE_MAX_QUEUE,
    ENGINE_QUEUE_TIMEOUT_SECONDS,
    POOL_SIZE,
    STOCKFISH_HASH_MB,
    STOCKFISH_PATH,
    STOCKFISH_THREADS,
)
from services.analysis import analyze_move_cp, compute_game_accuracy, move_accuracy, win_percent

__all__ = [
    "ENGINE_MAX_QUEUE",
    "ENGINE_QUEUE_TIMEOUT_SECONDS",
    "POOL_SIZE",
    "STOCKFISH_PATH",
    "AdmissionGate",
    "EngineBusy",
    "analyze_move_cp",
    "compute_game_accuracy",
    "engine_status",
    "get_engine",
    "get_stockfish_instance",
    "move_accuracy",
    "release_stockfish_instance",
    "shutdown_pool",
    "start_pool",
    "win_percent",
]

logging.getLogger("stockfish").setLevel(logging.ERROR)

ENGINE_ONLINE = "online"
ENGINE_UNAVAILABLE = "Engine unavailable"
# A full-game review was admitted when /analyse-game answered "queued"; it waits
# this long for an instance instead of being dropped half-way (RATE-LIMITS ADR).
BACKGROUND_ACQUIRE_TIMEOUT_SECONDS = 600
MIN_RETRY_AFTER_SECONDS = 1
QUIT_WAIT_SECONDS = 2


class PriorityPool:
    """
    The idle instances, handed out foreground-first (ADR 0016).

    `get(background=True)` (a review) waits while any foreground request is waiting,
    so a bot move never queues behind a review's next ply. Same surface as the
    queue.Queue it replaces (put / get / get_nowait / empty / qsize).
    """

    def __init__(self) -> None:
        self._idle: deque = deque()
        self._cond = threading.Condition()
        self._foreground_waiting = 0

    def put(self, sf: object) -> None:
        with self._cond:
            self._idle.append(sf)
            self._cond.notify_all()

    def get(self, timeout: float, background: bool = False) -> object:
        with self._cond:
            if not background:
                self._foreground_waiting += 1
            try:
                ready = (lambda: self._idle and not self._foreground_waiting) if background else (lambda: self._idle)
                if not self._cond.wait_for(ready, timeout=timeout):
                    raise _queue.Empty
                return self._idle.popleft()
            finally:
                if not background:
                    self._foreground_waiting -= 1
                    self._cond.notify_all()

    def get_nowait(self) -> object:
        with self._cond:
            if not self._idle:
                raise _queue.Empty
            return self._idle.popleft()

    def empty(self) -> bool:
        with self._cond:
            return not self._idle

    def qsize(self) -> int:
        with self._cond:
            return len(self._idle)


_pool = PriorityPool()
_pool_lock = threading.Lock()
_pool_initialized = False
# How many Stockfish instances are running (0: no engine at all).
_pool_capacity = 0


class EngineBusy(Exception):
    """Every instance is in use and the wait queue is full, or the wait timed out (HTTP 503)."""

    def __init__(self, retry_after_seconds: int):
        super().__init__("Engine busy")
        self.retry_after_seconds = retry_after_seconds


class AdmissionGate:
    """
    Counts requests that use or wait for an engine; refuses (never blocks) past `slots`.

    slots = STOCKFISH_POOL_SIZE (in use) + ENGINE_MAX_QUEUE (waiting).
    """

    def __init__(self, slots: int):
        self._slots = threading.BoundedSemaphore(slots) if slots > 0 else None

    def try_enter(self) -> bool:
        return self._slots is not None and self._slots.acquire(blocking=False)

    def leave(self) -> None:
        if self._slots is not None:
            self._slots.release()


_gate = AdmissionGate(POOL_SIZE + ENGINE_MAX_QUEUE)


def _new_instance() -> Stockfish:
    return Stockfish(
        path=STOCKFISH_PATH or "stockfish",
        parameters={"Threads": STOCKFISH_THREADS, "Hash": STOCKFISH_HASH_MB},
    )


def _process(sf: object):
    """The instance's subprocess.Popen, when it has one (fakes in tests do not)."""
    return getattr(sf, "_stockfish", None)


def is_alive(sf: object) -> bool:
    proc = _process(sf)
    return proc is None or proc.poll() is None


def _quit(sf: object) -> None:
    """Stop an instance's process for good: UCI quit, then kill if it lingers."""
    try:
        quit_command = getattr(sf, "send_quit_command", None)
        if quit_command is not None:
            quit_command()
    except Exception as e:
        logging.warning(f"Stockfish quit failed: {e}")
    proc = _process(sf)
    if proc is not None and proc.poll() is None:
        proc.kill()
        proc.wait(timeout=QUIT_WAIT_SECONDS)


def _replace(broken: object) -> None:
    """Quit a broken instance and start a fresh one in its place (capacity shrinks if that fails)."""
    global _pool_capacity
    _quit(broken)
    try:
        _pool.put(_new_instance())
        logging.warning("Stockfish instance replaced after a failure")
    except Exception as e:
        with _pool_lock:
            _pool_capacity = max(0, _pool_capacity - 1)
        logging.error(f"Stockfish instance could not be replaced ({e}); pool capacity {_pool_capacity}")


def _give_back(sf: object, failed: bool = False) -> None:
    """Return a leased instance: healthy ones go back to the pool, the rest are replaced."""
    if failed or not is_alive(sf):
        _replace(sf)
    else:
        _pool.put(sf)


def _init_pool() -> None:
    global _pool_initialized, _pool_capacity
    with _pool_lock:
        if _pool_initialized:
            return
        for _ in range(POOL_SIZE):
            try:
                _pool.put(_new_instance())
                _pool_capacity += 1
            except Exception as e:
                logging.error(f"Stockfish pool init failed: {e}")
        _pool_initialized = True


def start_pool() -> None:
    """Startup hook (main.py lifespan): start the instances before the first request."""
    _init_pool()


def shutdown_pool() -> None:
    """Shutdown hook (main.py lifespan): quit every idle instance; the pool can start again later."""
    global _pool_initialized, _pool_capacity
    with _pool_lock:
        while True:
            try:
                _quit(_pool.get_nowait())
            except _queue.Empty:
                break
        _pool_initialized = False
        _pool_capacity = 0


def _retry_after_seconds() -> int:
    return max(MIN_RETRY_AFTER_SECONDS, math.ceil(ENGINE_QUEUE_TIMEOUT_SECONDS))


def _busy(reason: str) -> EngineBusy:
    logging.warning(f"Stockfish pool busy: {reason}")
    return EngineBusy(_retry_after_seconds())


class _EngineCtx:
    """
    Context manager: acquires an engine from the pool, returns it on exit.

    Bounded (RATE-LIMITS): raises EngineBusy when the wait queue is full (at
    once) or no instance frees up within ENGINE_QUEUE_TIMEOUT_SECONDS. Yields
    None when no Stockfish could be started at all ("Engine unavailable").
    An exception inside the `with` block replaces the instance (ADR 0016).
    """

    def __init__(self, depth: int):
        self.depth = depth
        self._sf: Stockfish | None = None
        self._gate: AdmissionGate | None = None
        self._admitted = False

    def __enter__(self) -> Stockfish | None:
        _init_pool()
        if _pool_capacity == 0:
            return None
        gate = _gate
        if not gate.try_enter():
            raise _busy("wait queue full")
        try:
            self._sf = _pool.get(timeout=ENGINE_QUEUE_TIMEOUT_SECONDS)
        except _queue.Empty:
            gate.leave()
            raise _busy(f"no instance within {ENGINE_QUEUE_TIMEOUT_SECONDS}s") from None
        self._gate, self._admitted = gate, True
        try:
            self._sf.set_depth(self.depth)
            return self._sf
        except Exception as e:
            logging.error(f"Stockfish set_depth failed: {e}")
            self.__exit__(type(e), e, None)
            return None

    def __exit__(self, exc_type: type | None = None, *_: object) -> None:
        if self._sf is not None:
            _give_back(self._sf, failed=exc_type is not None)
            self._sf = None
        if self._admitted and self._gate is not None:
            self._gate.leave()
            self._admitted = False


def get_engine(depth: int = 15) -> "_EngineCtx":
    """Usage: `with get_engine(18) as sf:` — sf is None without Stockfish; raises EngineBusy when saturated."""
    return _EngineCtx(depth)


def engine_status() -> str:
    """For GET /health: never takes an instance, so a busy pool cannot block it."""
    _init_pool()
    return ENGINE_ONLINE if _pool_capacity > 0 else ENGINE_UNAVAILABLE


# Background full-game reviews only (services/review.py). Not behind the request
# gate: the review was admitted when /analyse-game answered, so it waits for an
# instance rather than being rejected half-way (RATE-LIMITS ADR). It yields to
# waiting requests (PriorityPool, ADR 0016).
def get_stockfish_instance(depth: int = 15) -> Stockfish | None:
    _init_pool()
    if _pool_capacity == 0:
        return None
    try:
        sf = _pool.get(timeout=BACKGROUND_ACQUIRE_TIMEOUT_SECONDS, background=True)
    except _queue.Empty:
        logging.error("get_stockfish_instance: no instance within the background wait")
        return None
    try:
        sf.set_depth(depth)
        return sf
    except Exception as e:
        logging.error(f"get_stockfish_instance failed: {e}")
        _give_back(sf, failed=True)
        return None


def release_stockfish_instance(sf: Stockfish | None, failed: bool = False) -> None:
    if sf is not None:
        _give_back(sf, failed=failed)
