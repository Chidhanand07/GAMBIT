"""
MAVERICK style policy: loads the exported weights (style_model.npz) once and ranks
moves "like the user" through the `StylePolicy` interface (style_policy.py, ADR 0015).

The model is optional. When the weights are missing, fail their checksum or cannot be
read, the style model is "unavailable": `_load_model()` answers None, /style-move
answers 503 and the computer opponent plays without it.

Loading happens once per process: at startup (main.py lifespan calls `load_style_policy`)
or, when nothing called that (tests, scripts), on first use.
"""

import threading
from typing import Any

import chess

from config import MODEL_PATH, MODEL_SHA256, MODEL_URL
from services.model_store import MODEL_READY, ensure_model
from services.model_store import download_to as download_model
from style_policy import NumpyStylePolicy, StylePolicy

MODEL_LOAD_FAILED = "load_failed"

_model: StylePolicy | None = None
# Outcome of the one attempt to obtain and load the weights (None = not tried yet).
_model_status: str | None = None
_load_lock = threading.Lock()


def _read_weights() -> StylePolicy:
    return NumpyStylePolicy.load(MODEL_PATH)


def _load_model() -> StylePolicy | None:
    """The loaded policy, or None when the style model is unavailable. Tried once per process."""
    global _model, _model_status
    if _model_status is not None:
        return _model
    with _load_lock:
        if _model_status is not None:
            return _model
        status = ensure_model(MODEL_PATH, MODEL_URL, MODEL_SHA256, download=download_model)
        if status == MODEL_READY:
            try:
                _model = _read_weights()
            except Exception as e:
                print(f"[style_engine] WARNING: {MODEL_PATH} could not be loaded: {e}")
                status = MODEL_LOAD_FAILED
        _model_status = status
    if _model is None:
        print(f"[style_engine] WARNING: style model unavailable ({status}); MAVERICK plays without it.")
    else:
        print(f"[style_engine] Loaded {MODEL_PATH} (numpy backend)")
    return _model


def load_style_policy() -> StylePolicy | None:
    """Startup hook (main.py lifespan): load the weights before the first request."""
    return _load_model()


def style_model_loaded() -> bool:
    return _model is not None


def style_model_status() -> str | None:
    """MODEL_READY when loaded; otherwise why the style model is unavailable."""
    return _model_status


def get_style_move(fen: str, top_k: int = 3) -> dict[str, Any] | None:
    policy = _load_model()
    if policy is None:
        return None

    try:
        board = chess.Board(fen)
    except ValueError as e:
        raise ValueError(f"Invalid FEN: {fen}") from e

    ranked = policy.rank(board)[: max(0, top_k)]
    candidates = [{"san": board.san(move), "uci": move.uci(), "confidence": round(prob, 4)} for move, prob in ranked]
    if not candidates:
        return None
    return {"fen": fen, "top_move": candidates[0], "candidates": candidates}
