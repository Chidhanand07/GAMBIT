"""
Memory readings for GET /health and the 80% warning (ADR 0017).

The container's cgroup is the number Render enforces: it counts this Python process
AND its Stockfish children. So readings come from the cgroup when it is visible
(v2: memory.current / memory.peak; v1: usage_in_bytes / max_usage_in_bytes) and fall
back to this process's VmRSS / VmHWM from /proc/self/status. Anything unreadable gives
None; a reading never raises, so /health can never fail because of it.
"""

from __future__ import annotations

import json
import logging
import threading
from dataclasses import dataclass

MIB = 1024 * 1024
CGROUP_V2 = ("/sys/fs/cgroup/memory.current", "/sys/fs/cgroup/memory.peak")
CGROUP_V1 = ("/sys/fs/cgroup/memory/memory.usage_in_bytes", "/sys/fs/cgroup/memory/memory.max_usage_in_bytes")
PROC_STATUS = "/proc/self/status"
# After a warning, the next one waits until usage has dropped below this share of the threshold.
REARM_RATIO = 0.9

log = logging.getLogger("gambit.memory")


@dataclass(frozen=True)
class MemoryReading:
    rss_mb: float | None
    peak_mb: float | None
    source: str  # "cgroup" | "process" | "unavailable"


_UNAVAILABLE = MemoryReading(None, None, "unavailable")


def _read_int(path: str) -> int | None:
    try:
        with open(path) as f:
            value = f.read().strip()
    except OSError:
        return None
    return int(value) if value.isdigit() else None


def _from_cgroup(paths: tuple[str, str]) -> MemoryReading | None:
    current = _read_int(paths[0])
    if current is None:
        return None
    peak = _read_int(paths[1])
    return MemoryReading(round(current / MIB, 1), None if peak is None else round(peak / MIB, 1), "cgroup")


def _from_proc(path: str) -> MemoryReading | None:
    fields: dict[str, float] = {}
    try:
        with open(path) as f:
            for line in f:
                key, _, rest = line.partition(":")
                if key in ("VmRSS", "VmHWM"):
                    fields[key] = round(int(rest.split()[0]) / 1024, 1)  # kB -> MiB
    except (OSError, ValueError, IndexError):
        return None
    if "VmRSS" not in fields:
        return None
    return MemoryReading(fields["VmRSS"], fields.get("VmHWM"), "process")


def read_memory() -> MemoryReading:
    """Container memory when the cgroup is visible, else this process's; never raises."""
    try:
        return _from_cgroup(CGROUP_V2) or _from_cgroup(CGROUP_V1) or _from_proc(PROC_STATUS) or _UNAVAILABLE
    except Exception:  # a reading must never break /health
        return _UNAVAILABLE


class MemoryWatch:
    """Logs ONE structured warning each time usage crosses `ratio` of `limit_mb` (re-arms below 90% of it)."""

    def __init__(self, limit_mb: float, ratio: float, reader=read_memory):
        self.threshold_mb = limit_mb * ratio
        self._limit_mb = limit_mb
        self._reader = reader
        self._armed = True
        self._lock = threading.Lock()

    def check(self) -> bool:
        """Read once; True when this call logged the warning."""
        reading = self._reader()
        if reading.rss_mb is None:
            return False
        with self._lock:
            if self._armed and reading.rss_mb >= self.threshold_mb:
                self._armed = False
                log.warning(json.dumps(self._event(reading)))
                return True
            if not self._armed and reading.rss_mb < self.threshold_mb * REARM_RATIO:
                self._armed = True
        return False

    def _event(self, reading: MemoryReading) -> dict:
        return {
            "event": "memory_high",
            "memory_rss_mb": reading.rss_mb,
            "memory_peak_mb": reading.peak_mb,
            "source": reading.source,
            "threshold_mb": round(self.threshold_mb, 1),
            "limit_mb": self._limit_mb,
        }
