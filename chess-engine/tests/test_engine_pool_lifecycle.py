"""
engine.py pool lifecycle (ADR 0016): UCI options, crashed instances quit and replaced
(never leaked), shutdown, requests before reviews, and one review at a time.
"""

import queue
import threading
import time

import pytest

import engine
from services import review
from tests.conftest import REAL_POOL_SIZE


class Proc:
    """Stands in for subprocess.Popen: alive until killed or `die()`."""

    def __init__(self):
        self.returncode = None

    def poll(self):
        return self.returncode

    def die(self):
        self.returncode = 1

    def kill(self):
        self.returncode = -9

    def wait(self, timeout=None):
        return self.returncode


class ProcFake:
    """A pool instance with a process: records quit, can crash."""

    live: list["ProcFake"] = []

    def __init__(self):
        self._stockfish = Proc()
        self.quit_calls = 0
        ProcFake.live.append(self)

    def set_depth(self, depth):
        if self._stockfish.poll() is not None:
            raise BrokenPipeError("engine process gone")

    def send_quit_command(self):
        self.quit_calls += 1
        self._stockfish.kill()
        ProcFake.live.remove(self)


@pytest.fixture
def proc_pool(monkeypatch, real_pool):
    """The real pool over ProcFake instances; new instances are ProcFakes too."""
    ProcFake.live = []
    while not real_pool.empty():
        real_pool.get_nowait()
    for _ in range(REAL_POOL_SIZE):
        real_pool.put(ProcFake())
    monkeypatch.setattr(engine, "_new_instance", ProcFake)
    return real_pool


def test_every_instance_gets_threads_and_hash(monkeypatch):
    seen = {}

    class Recorder:
        def __init__(self, path, parameters):
            seen.update(path=path, parameters=parameters)

    monkeypatch.setattr(engine, "Stockfish", Recorder)
    monkeypatch.setattr(engine, "STOCKFISH_THREADS", 1)
    monkeypatch.setattr(engine, "STOCKFISH_HASH_MB", 16)
    engine._new_instance()
    assert seen["parameters"] == {"Threads": 1, "Hash": 16}


def test_a_crashed_instance_is_quit_and_replaced(proc_pool):
    with engine.get_engine(5) as sf:
        sf._stockfish.die()
    assert sf not in ProcFake.live and sf.quit_calls == 1
    assert proc_pool.qsize() == REAL_POOL_SIZE
    assert all(f._stockfish.poll() is None for f in ProcFake.live)


def test_an_error_while_in_use_replaces_the_instance(proc_pool):
    with pytest.raises(RuntimeError), engine.get_engine(5) as sf:
        raise RuntimeError("bad UCI output")
    assert sf.quit_calls == 1
    assert proc_pool.qsize() == REAL_POOL_SIZE and len(ProcFake.live) == REAL_POOL_SIZE


def test_a_failed_replacement_shrinks_the_pool_instead_of_lying(proc_pool, monkeypatch):
    def broken():
        raise OSError("no stockfish")

    monkeypatch.setattr(engine, "_new_instance", broken)
    with engine.get_engine(5) as sf:
        sf._stockfish.die()
    assert engine._pool_capacity == REAL_POOL_SIZE - 1
    assert proc_pool.qsize() == REAL_POOL_SIZE - 1


def test_no_instance_leaks_over_many_requests_with_failures(proc_pool):
    """Leak regression: 300 leases, every 10th crashing; live processes stay at the pool size."""
    for i in range(300):
        with engine.get_engine(5) as sf:
            if i % 10 == 0:
                sf._stockfish.die()
    assert len(ProcFake.live) == REAL_POOL_SIZE == proc_pool.qsize()


def test_shutdown_quits_every_idle_instance(proc_pool):
    instances = list(ProcFake.live)
    engine.shutdown_pool()
    assert all(f.quit_calls == 1 for f in instances)
    assert proc_pool.empty() and engine._pool_capacity == 0 and engine._pool_initialized is False


def test_a_review_lease_failure_replaces_the_instance(proc_pool):
    sf = engine.get_stockfish_instance(depth=5)
    engine.release_stockfish_instance(sf, failed=True)
    assert sf.quit_calls == 1 and proc_pool.qsize() == REAL_POOL_SIZE


def test_requests_are_served_before_reviews():
    pool = engine.PriorityPool()
    got: list[str] = []
    background = threading.Thread(target=lambda: got.append(("review", pool.get(5, background=True))))
    background.start()
    time.sleep(0.05)
    foreground = threading.Thread(target=lambda: got.append(("request", pool.get(5))))
    foreground.start()
    time.sleep(0.05)
    pool.put("sf-1")
    foreground.join(1)
    assert got == [("request", "sf-1")]  # the review was waiting first, the request still won
    pool.put("sf-2")
    background.join(1)
    assert got[1] == ("review", "sf-2")


def test_a_review_waits_while_any_request_waits():
    pool = engine.PriorityPool()
    pool.put("sf")
    pool._foreground_waiting = 1  # a request is waiting
    with pytest.raises(queue.Empty):
        pool.get(0.05, background=True)
    pool._foreground_waiting = 0
    assert pool.get(0.05, background=True) == "sf"


def test_reviews_never_run_in_parallel(monkeypatch):
    active, peak = [0], [0]
    lock = threading.Lock()

    def slow_review(game_id, pgn, seams):
        with lock:
            active[0] += 1
            peak[0] = max(peak[0], active[0])
        time.sleep(0.05)
        with lock:
            active[0] -= 1
        return review.ANALYSIS_SAVED

    monkeypatch.setattr(review, "_run_review", slow_review)
    threads = [threading.Thread(target=review.run_full_game_analysis, args=(str(i), "", None)) for i in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert peak[0] == 1
