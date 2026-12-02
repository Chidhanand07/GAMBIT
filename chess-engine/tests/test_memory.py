"""services/memory.py and the /health memory fields (ADR 0017)."""

import json
import logging

import pytest

from services import memory
from services.memory import MemoryReading, MemoryWatch, read_memory
from tests.conftest import health_core

MIB = 1024 * 1024


@pytest.fixture
def paths(monkeypatch, tmp_path):
    """Point every source at files under tmp_path that do not exist yet."""
    p = {
        "v2": (str(tmp_path / "v2.current"), str(tmp_path / "v2.peak")),
        "v1": (str(tmp_path / "v1.usage"), str(tmp_path / "v1.max")),
        "proc": str(tmp_path / "status"),
    }
    monkeypatch.setattr(memory, "CGROUP_V2", p["v2"])
    monkeypatch.setattr(memory, "CGROUP_V1", p["v1"])
    monkeypatch.setattr(memory, "PROC_STATUS", p["proc"])
    return p


def write(path, text):
    with open(path, "w") as f:
        f.write(text)


def test_cgroup_v2_first(paths):
    write(paths["v2"][0], str(300 * MIB))
    write(paths["v2"][1], str(410 * MIB))
    write(paths["proc"], "VmHWM:\t  1024 kB\nVmRSS:\t  1024 kB\n")
    assert read_memory() == MemoryReading(300.0, 410.0, "cgroup")


def test_cgroup_v1_when_v2_is_absent(paths):
    write(paths["v1"][0], str(200 * MIB))
    write(paths["v1"][1], str(250 * MIB))
    assert read_memory() == MemoryReading(200.0, 250.0, "cgroup")


def test_peak_is_none_on_kernels_without_memory_peak(paths):
    write(paths["v2"][0], str(100 * MIB))
    assert read_memory() == MemoryReading(100.0, None, "cgroup")


def test_process_status_when_no_cgroup(paths):
    write(paths["proc"], "Name:\tpython\nVmHWM:\t  204800 kB\nVmRSS:\t  102400 kB\n")
    assert read_memory() == MemoryReading(100.0, 200.0, "process")


def test_nothing_readable_is_none_not_an_error(paths):
    write(paths["v2"][0], "max")  # not a number
    assert read_memory() == MemoryReading(None, None, "unavailable")


def test_health_reports_memory_and_never_fails_without_it(client, monkeypatch):
    import routers.health

    monkeypatch.setattr(routers.health, "read_memory", lambda: MemoryReading(123.4, 234.5, "cgroup"))
    body = client.get("/health").json()
    assert (body["memory_rss_mb"], body["memory_peak_mb"]) == (123.4, 234.5)
    monkeypatch.setattr(routers.health, "read_memory", lambda: MemoryReading(None, None, "unavailable"))
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["memory_rss_mb"] is None
    assert health_core(res)["status"] == "ok"


def test_the_warning_is_logged_once_per_crossing(caplog):
    readings = iter([300, 420, 450, 500, 360, 430])
    watch = MemoryWatch(512, 0.8, reader=lambda: MemoryReading(float(next(readings)), None, "cgroup"))
    with caplog.at_level(logging.WARNING, logger="gambit.memory"):
        logged = [watch.check() for _ in range(6)]
    # 300 below; 420 crosses 409.6 -> warn; 450, 500 stay above -> quiet; 360 < 90% re-arms; 430 warns again.
    assert logged == [False, True, False, False, False, True]
    event = json.loads(caplog.records[0].getMessage())
    assert event["event"] == "memory_high"
    assert event["memory_rss_mb"] == 420.0 and event["limit_mb"] == 512


def test_an_unreadable_memory_never_warns():
    assert MemoryWatch(512, 0.8, reader=lambda: MemoryReading(None, None, "unavailable")).check() is False
