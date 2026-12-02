"""GET /health: the engine's only public endpoint (platform health checks)."""

from fastapi import APIRouter

from seams import EngineSeams
from services.memory import read_memory


def build_router(seams: EngineSeams) -> APIRouter:
    router = APIRouter()

    @router.get("/health")
    def health():
        # Never takes a pool instance: taking one without releasing it emptied the pool
        # (G18), and waiting for one let a busy pool block the platform's health checks
        # (RATE-LIMITS). "online" means at least one Stockfish started.
        # memory_*_mb: the container's memory (cgroup, Stockfish included) in MiB, or this
        # process's when the cgroup is not visible; null when unreadable (ADR 0017).
        memory = read_memory()
        return {
            "status": "ok",
            "engine": seams.engine_status(),
            "memory_rss_mb": memory.rss_mb,
            "memory_peak_mb": memory.peak_mb,
        }

    return router
