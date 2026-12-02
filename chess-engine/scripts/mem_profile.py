"""
Memory profile of the engine image under a hard memory limit (ADR 0014).

    python scripts/mem_profile.py --image gambit-engine:test [--memory 512m] [--pool-size 1] [--json out.json]

Runs four scenarios, each in a FRESH container started with `docker run --memory=<limit>`,
and reads the container's cgroup (v2: memory.current / memory.peak, v1 fallbacks), so
the numbers include the Stockfish child processes, not just Python:

  a  idle after startup (first /health answered, then 10 s settle)
  b  50 sequential bot moves at each difficulty (easy, medium, hard)
  c  one full-game review (POST /analyse-game) while bot moves are requested
  d  300 sequential bot moves; memory.current after every 50 (leak check)

Nothing here talks to a real database: scenario c points SUPABASE_URL at a stub served
by this script on the host (it answers the two PostgREST calls a review makes).
The script prints a markdown table and, with --json, writes the raw numbers.
Needs Docker and python-chess on the host. Standard library otherwise.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import chess
import chess.pgn

ENGINE_KEY = "mem-profile-key"  # throwaway; the container only lives for the profile
FAKE_SUPABASE_KEY = "profile.fake.key"  # JWT-shaped placeholder, never a real key
HOST_PORT = 18001
STUB_PORT = 18080
DIFFICULTIES = ("easy", "medium", "hard")
MIB = 1024 * 1024
REVIEW_PLIES = 60

# ── cgroup + per-process readings (inside the container) ──────────────────────

_READ_MEMORY = r"""
cg=/sys/fs/cgroup
if [ -f $cg/memory.current ]; then cur=$(cat $cg/memory.current); peak=$(cat $cg/memory.peak 2>/dev/null || echo 0)
  anon=$(awk '$1=="anon"{print $2}' $cg/memory.stat); file=$(awk '$1=="file"{print $2}' $cg/memory.stat)
  oom=$(awk '$1=="oom_kill"{print $2}' $cg/memory.events)
else m=$cg/memory; cur=$(cat $m/memory.usage_in_bytes); peak=$(cat $m/memory.max_usage_in_bytes)
  anon=$(awk '$1=="total_rss"{print $2}' $m/memory.stat); file=$(awk '$1=="total_cache"{print $2}' $m/memory.stat)
  oom=$(cat $m/memory.oom_control | awk '$1=="oom_kill"{print $2}')
fi
echo "$cur $peak $anon $file ${oom:-0}"
"""

_READ_PROCESSES = r"""
for p in /proc/[0-9]*; do
  n=$(cat $p/comm 2>/dev/null) || continue
  r=$(awk '/^VmRSS/{print $2}' $p/status 2>/dev/null)
  [ -n "$r" ] && echo "$n $r"
done
"""


def _exec(container: str, script: str) -> str:
    return subprocess.run(
        ["docker", "exec", container, "sh", "-c", script], capture_output=True, text=True, check=True
    ).stdout


def read_memory(container: str) -> dict:
    cur, peak, anon, file, oom = (int(x or 0) for x in _exec(container, _READ_MEMORY).split())
    return {
        "current_mb": cur / MIB,
        "peak_mb": peak / MIB,
        "anon_mb": anon / MIB,
        "file_mb": file / MIB,
        "oom_kills": oom,
    }


def read_processes(container: str) -> dict[str, float]:
    """RSS per process name in MiB (summed when a name repeats, e.g. two Stockfish)."""
    out: dict[str, float] = {}
    for line in _exec(container, _READ_PROCESSES).splitlines():
        name, kb = line.rsplit(" ", 1)
        out[name] = out.get(name, 0.0) + int(kb) / 1024
    return out


# ── PostgREST stub for scenario c ─────────────────────────────────────────────


class _Stub(BaseHTTPRequestHandler):
    """GET /rest/v1/games -> one completed game; PATCH -> saved. Records PATCHes."""

    patched = threading.Event()

    def _reply(self, body: bytes) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:  # noqa: N802 (http.server API)
        self._reply(json.dumps([{"id": "x", "status": "completed"}]).encode())

    def do_PATCH(self) -> None:  # noqa: N802
        self.rfile.read(int(self.headers.get("Content-Length") or 0))
        _Stub.patched.set()
        self._reply(b"[]")

    def log_message(self, *_args) -> None:
        pass


def start_stub() -> ThreadingHTTPServer:
    server = ThreadingHTTPServer(("0.0.0.0", STUB_PORT), _Stub)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


# ── container lifecycle + HTTP ────────────────────────────────────────────────


def start_container(image: str, memory: str, pool_size: int) -> str:
    cmd = ["docker", "run", "-d", f"--memory={memory}", f"--memory-swap={memory}", "--cpus=1"]
    cmd += ["-p", f"{HOST_PORT}:8001", "--add-host=host.docker.internal:host-gateway"]
    env = {
        "ENGINE_SHARED_SECRET": ENGINE_KEY,
        "STOCKFISH_POOL_SIZE": str(pool_size),
        "SUPABASE_URL": f"http://host.docker.internal:{STUB_PORT}",
        "SUPABASE_SECRET_KEY": FAKE_SUPABASE_KEY,
    }
    for k, v in env.items():
        cmd += ["-e", f"{k}={v}"]
    return subprocess.run([*cmd, image], capture_output=True, text=True, check=True).stdout.strip()


def stop_container(container: str) -> None:
    subprocess.run(["docker", "rm", "-f", container], capture_output=True)


def container_state(container: str) -> str:
    """'running', or how the container ended (e.g. 'exited 137 oom=true')."""
    fmt = "{{.State.Status}} {{.State.ExitCode}} oom={{.State.OOMKilled}}"
    out = subprocess.run(["docker", "inspect", "-f", fmt, container], capture_output=True, text=True)
    state = out.stdout.strip()
    return "running" if state.startswith("running") else state


def call(method: str, path: str, body: dict | None = None, timeout: float = 120) -> tuple[int, dict]:
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"http://127.0.0.1:{HOST_PORT}{path}", data=data, method=method)
    req.add_header("Content-Type", "application/json")
    req.add_header("X-Engine-Key", ENGINE_KEY)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:
            return res.status, json.loads(res.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, {}


def wait_healthy(deadline_s: float = 180) -> dict:
    end = time.monotonic() + deadline_s
    while time.monotonic() < end:
        try:
            status, body = call("GET", "/health", timeout=5)
            if status == 200:
                return body
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            pass
        time.sleep(1)
    raise RuntimeError("engine did not answer /health in time")


# ── workloads ─────────────────────────────────────────────────────────────────


class BotGame:
    """MAVERICK plays both sides; a finished game starts over. Counts errors."""

    def __init__(self, difficulty: str):
        self.difficulty = difficulty
        self.board = chess.Board()
        self.errors = 0

    def move(self) -> None:
        if self.board.is_game_over():
            self.board = chess.Board()
        status, body = call("POST", "/computer-move", {"fen": self.board.fen(), "difficulty": self.difficulty})
        if status != 200 or "uci" not in body:
            self.errors += 1
            self.board = chess.Board()
            return
        self.board.push_uci(body["uci"])


def sample_peak(container: str, stop: threading.Event, out: list) -> None:
    """memory.current every 0.5 s from container start (so a startup OOM is still seen)."""
    while not stop.is_set():
        try:
            out.append(read_memory(container)["current_mb"])
        except (subprocess.CalledProcessError, ValueError):
            pass  # not started yet, or already gone
        stop.wait(0.5)


def review_pgn() -> str:
    board, game = chess.Board(), chess.pgn.Game()
    node = game
    for ply in range(REVIEW_PLIES):
        moves = sorted(board.legal_moves, key=lambda m: m.uci())
        if not moves:
            break
        move = moves[(ply * 7) % len(moves)]
        node = node.add_variation(move)
        board.push(move)
    return str(game)


# ── scenarios ─────────────────────────────────────────────────────────────────


def scenario_a(container: str) -> dict:
    time.sleep(10)
    return {"memory": read_memory(container)}


def scenario_b(container: str) -> dict:
    errors = {}
    for difficulty in DIFFICULTIES:
        game = BotGame(difficulty)
        for _ in range(50):
            game.move()
        errors[difficulty] = game.errors
    return {"memory": read_memory(container), "errors": errors}


def scenario_c(container: str) -> dict:
    _Stub.patched.clear()
    status, _ = call(
        "POST", "/analyse-game", {"game_id": str(uuid.uuid4()), "pgn": review_pgn(), "time_control": "600"}
    )
    game, started = BotGame("medium"), time.monotonic()
    moves = 0
    while not _Stub.patched.is_set() and time.monotonic() - started < 900:
        game.move()
        moves += 1
    return {
        "memory": read_memory(container),
        "queued_status": status,
        "review_saved": _Stub.patched.is_set(),
        "review_seconds": round(time.monotonic() - started, 1),
        "bot_moves_during_review": moves,
        "errors": {"medium": game.errors},
    }


def scenario_d(container: str) -> dict:
    game, trend = BotGame("medium"), []
    for i in range(1, 301):
        game.move()
        if i % 50 == 0:
            time.sleep(2)
            trend.append(round(read_memory(container)["current_mb"], 1))
    return {"memory": read_memory(container), "trend_current_mb": trend, "errors": {"medium": game.errors}}


SCENARIOS = {"a": scenario_a, "b": scenario_b, "c": scenario_c, "d": scenario_d}


def run_scenario(name: str, args: argparse.Namespace) -> dict:
    container = start_container(args.image, args.memory, args.pool_size)
    samples: list[float] = []
    stop = threading.Event()
    threading.Thread(target=sample_peak, args=(container, stop, samples), daemon=True).start()
    try:
        return _measure(name, container, samples)
    finally:
        stop.set()
        stop_container(container)


def _measure(name: str, container: str, samples: list[float]) -> dict:
    try:
        health = wait_healthy()
        result = SCENARIOS[name](container)
        result["processes_mb"] = {k: round(v, 1) for k, v in read_processes(container).items()}
        result["health"] = health
    except (RuntimeError, subprocess.CalledProcessError, urllib.error.URLError, ConnectionError, TimeoutError) as e:
        # Never started, or died (e.g. the OOM killer took uvicorn): report it with the last samples.
        result = {"error": repr(e), "memory": _last_memory(samples), "log_tail": _log_tail(container)}
    result["container"] = container_state(container)
    result["max_sampled_current_mb"] = round(max(samples, default=0.0), 1)
    return result


def _log_tail(container: str, lines: int = 15) -> str:
    out = subprocess.run(["docker", "logs", "--tail", str(lines), container], capture_output=True, text=True)
    return (out.stdout + out.stderr)[-2000:]


def _last_memory(samples: list[float]) -> dict:
    top = max(samples, default=0.0)
    return {
        "current_mb": samples[-1] if samples else 0.0,
        "peak_mb": top,
        "anon_mb": 0.0,
        "file_mb": 0.0,
        "oom_kills": -1,
    }


def image_size_mb(image: str) -> float:
    out = subprocess.run(["docker", "image", "inspect", "-f", "{{.Size}}", image], capture_output=True, text=True)
    return round(int(out.stdout.strip() or 0) / MIB, 1)


def markdown(label: str, results: dict, size_mb: float) -> str:
    rows = [f"### {label} (image {size_mb} MiB)", "", "| Scenario | peak MiB | current MiB | anon | file | notes |"]
    rows.append("|---|---|---|---|---|---|")
    for name, r in results.items():
        m = r["memory"]
        notes = {k: r[k] for k in ("errors", "trend_current_mb", "review_saved", "container", "error") if k in r}
        notes["oom_kills"] = m.get("oom_kills")
        rows.append(
            f"| {name} | {m['peak_mb']:.1f} | {m['current_mb']:.1f} "
            f"| {m['anon_mb']:.1f} | {m['file_mb']:.1f} | {notes} |"
        )
    return "\n".join(rows)


def main(argv: list[str]) -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--image", required=True)
    p.add_argument("--label", default=None)
    p.add_argument("--memory", default="512m")
    p.add_argument("--pool-size", type=int, default=1)
    p.add_argument("--scenarios", default="abcd")
    p.add_argument("--json", dest="json_path")
    p.add_argument("--max-peak-mb", type=float, help="exit 1 when any scenario peaks at or above this")
    p.add_argument("--max-growth", type=float, help="exit 1 when scenario d grows more than this fraction")
    args = p.parse_args(argv)
    stub = start_stub()
    try:
        results = {name: run_scenario(name, args) for name in args.scenarios}
    finally:
        stub.shutdown()
    size = image_size_mb(args.image)
    print(markdown(args.label or args.image, results, size))
    if args.json_path:
        payload = {"image": args.image, "image_size_mb": size, "pool_size": args.pool_size, "results": results}
        with open(args.json_path, "w") as f:
            json.dump(payload, f, indent=2)
    failures = budget_failures(results, args.max_peak_mb, args.max_growth)
    for failure in failures:
        print(f"BUDGET: {failure}")
    return 1 if failures else 0


def budget_failures(results: dict, max_peak_mb: float | None, max_growth: float | None) -> list[str]:
    """Pass criteria (ADR 0015): every peak under max_peak_mb; d's last reading within max_growth of its first."""
    failures = []
    for name, r in results.items():
        if "error" in r or r.get("container", "running") != "running":
            failures.append(f"scenario {name} did not finish: {r.get('error') or r.get('container')}")
        elif max_peak_mb is not None and r["memory"]["peak_mb"] >= max_peak_mb:
            failures.append(f"scenario {name} peaked at {r['memory']['peak_mb']:.1f} MiB (budget {max_peak_mb})")
    trend = results.get("d", {}).get("trend_current_mb") or []
    if max_growth is not None and len(trend) >= 2 and trend[-1] > trend[0] * (1 + max_growth):
        failures.append(f"scenario d grew from {trend[0]} to {trend[-1]} MiB (more than {max_growth:.0%})")
    return failures


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
