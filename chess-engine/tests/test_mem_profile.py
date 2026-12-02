"""scripts/mem_profile.py pass criteria (ADR 0014): the CI gate must fail on a real breach."""

from scripts.mem_profile import budget_failures


def run(peak, trend=None, **extra):
    r = {"memory": {"peak_mb": peak}, "container": "running", **extra}
    if trend is not None:
        r["trend_current_mb"] = trend
    return r


def test_within_budget_passes():
    results = {"a": run(300), "d": run(320, [300, 305, 310])}
    assert budget_failures(results, 350, 0.10) == []


def test_a_peak_at_or_over_the_budget_fails():
    assert budget_failures({"b": run(350)}, 350, None) == ["scenario b peaked at 350.0 MiB (budget 350)"]


def test_growth_over_300_moves_fails():
    (failure,) = budget_failures({"d": run(300, [250, 260, 290])}, None, 0.10)
    assert "grew from 250 to 290" in failure


def test_a_container_that_died_or_never_started_fails():
    dead = {"memory": {"peak_mb": 0}, "error": "RuntimeError('engine did not answer /health in time')"}
    assert budget_failures({"a": dead}, 350, 0.10)
    assert budget_failures({"a": run(100, container="exited 137 oom=true")}, None, None)
