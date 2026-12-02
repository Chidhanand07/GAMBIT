"""
style_policy.py without torch (ADR 0015): the StylePolicy contract, the numpy conv
against a plain loop, safe loading, and the runtime never importing torch.
"""

import os
import subprocess
import sys
import tracemalloc

import chess
import numpy as np
import pytest

import style_engine
from style_policy import FORMAT_VERSION, NumpyStylePolicy, StylePolicy, _conv3x3

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROMOTION = "8/P7/8/8/8/8/8/k6K w - - 0 1"


@pytest.fixture(scope="module")
def policy() -> NumpyStylePolicy:
    return NumpyStylePolicy.load(os.path.join(HERE, "style_model.npz"))


def test_the_policy_satisfies_the_interface(policy):
    ranked: StylePolicy = policy
    board = chess.Board()
    moves = ranked.rank(board)
    assert {m for m, _ in moves} == set(board.legal_moves)
    probs = [p for _, p in moves]
    assert probs == sorted(probs, reverse=True)
    assert sum(probs) == pytest.approx(1.0, abs=1e-6)


def test_under_promotions_are_left_out(policy):
    moves = [m for m, _ in policy.rank(chess.Board(PROMOTION))]
    promotions = [m for m in moves if m.promotion]
    assert promotions and all(m.promotion == chess.QUEEN for m in promotions)


def test_no_legal_move_ranks_nothing(policy):
    mated = "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3"
    assert policy.rank(chess.Board(mated)) == []


def test_the_conv_matches_a_plain_loop():
    rng = np.random.default_rng(0)
    x = rng.standard_normal((5, 8, 8)).astype(np.float32)
    w = rng.standard_normal((4, 5, 3, 3)).astype(np.float32)
    b = rng.standard_normal(4).astype(np.float32)
    padded = np.pad(x, ((0, 0), (1, 1), (1, 1)))
    expected = np.zeros((4, 8, 8), np.float32)
    for o in range(4):
        for r in range(8):
            for c in range(8):
                expected[o, r, c] = (w[o] * padded[:, r : r + 3, c : c + 3]).sum() + b[o]
    np.testing.assert_allclose(_conv3x3(x, w, b), expected, atol=1e-4)


def test_loading_refuses_pickles_and_unknown_formats(tmp_path):
    pickled = tmp_path / "pickled.npz"
    np.savez(pickled, format_version=np.array(FORMAT_VERSION), evil=np.array([object()], dtype=object))
    with pytest.raises(ValueError):
        NumpyStylePolicy.load(str(pickled))
    old = tmp_path / "old.npz"
    np.savez(old, format_version=np.array(FORMAT_VERSION + 1))
    with pytest.raises(ValueError, match="format_version"):
        NumpyStylePolicy.load(str(old))


def test_repeated_inference_does_not_accumulate_memory(policy):
    """Leak regression (ADR 0016): nothing per request is kept between calls."""
    board = chess.Board()
    for _ in range(20):
        policy.rank(board)
    tracemalloc.start()
    before = tracemalloc.get_traced_memory()[0]
    for _ in range(300):
        policy.rank(board)
    grown = tracemalloc.get_traced_memory()[0] - before
    tracemalloc.stop()
    assert grown < 256 * 1024, grown


def test_style_move_keeps_its_shape(policy, monkeypatch):
    monkeypatch.setattr(style_engine, "_model", policy)
    monkeypatch.setattr(style_engine, "_model_status", "ready")
    out = style_engine.get_style_move(chess.STARTING_FEN, top_k=3)
    assert set(out) == {"fen", "top_move", "candidates"}
    assert len(out["candidates"]) == 3
    assert set(out["top_move"]) == {"san", "uci", "confidence"}
    assert style_engine.get_style_move(chess.STARTING_FEN, top_k=0) is None


def test_the_engine_app_never_imports_torch():
    code = "import sys, main; assert 'torch' not in sys.modules, 'torch imported at runtime'"
    subprocess.run([sys.executable, "-c", code], check=True, cwd=HERE)
