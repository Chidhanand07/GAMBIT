"""
The numpy forward pass (style_policy.py) must rank moves exactly as the torch network
it was exported from (ADR 0015): same probabilities within 1e-4 and the same top-k
order, on 200+ fixed positions covering openings, middlegames, endgames and promotions.

DEV ONLY: needs torch (requirements-dev.txt); skipped when torch is not installed.
"""

import os
import random

import chess
import numpy as np
import pytest

torch = pytest.importorskip("torch")

from model import encode_board  # noqa: E402
from scripts.torch_policy import StylePolicyNet  # noqa: E402
from style_policy import NumpyStylePolicy  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ATOL = 1e-4
TOP_K = 5

PROMOTIONS = [
    "8/P7/8/8/8/8/8/k6K w - - 0 1",
    "8/8/8/8/8/8/p7/K6k b - - 0 1",
    "1n6/P7/8/8/8/8/8/k6K w - - 0 1",  # promote straight or by capture
    "r3k3/1P6/8/8/8/8/8/4K3 w q - 0 1",
    "4k3/8/8/8/8/8/1p6/R3K3 b Q - 0 1",
    "8/2P1P3/8/8/8/8/8/k6K w - - 0 1",
    "7k/6P1/8/8/8/8/8/K7 w - - 0 1",
    "3qk3/4P3/8/8/8/8/8/4K3 w - - 0 1",
]
ENDGAMES = [
    "8/8/8/4k3/8/8/4P3/4K3 w - - 0 1",
    "8/8/4k3/8/8/8/8/R3K3 w - - 0 1",
    "8/5k2/8/8/8/8/3QK3/8 w - - 0 1",
    "8/8/3k4/8/2B5/8/3KN3/8 w - - 0 1",
    "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1",
    "8/pp3k2/8/8/8/8/PP3K2/8 b - - 0 1",
    "4r1k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
    "8/8/8/3k4/3P4/3K4/8/8 b - - 0 1",
]


def _random_walk(seed: int, plies: int) -> chess.Board:
    rng = random.Random(seed)
    board = chess.Board()
    for _ in range(plies):
        moves = list(board.legal_moves)
        if not moves or board.is_game_over():
            break
        board.push(rng.choice(moves))
    return board


def _positions() -> list[str]:
    fens = [chess.STARTING_FEN, *PROMOTIONS, *ENDGAMES]
    for seed in range(70):
        fens.append(_random_walk(seed, 1 + seed % 12).fen())  # openings
    for seed in range(70, 150):
        fens.append(_random_walk(seed, 20 + seed % 25).fen())  # middlegames
    for seed in range(150, 210):
        fens.append(_random_walk(seed, 50 + seed % 60).fen())  # late / endgames
    unique = list(dict.fromkeys(f for f in fens if any(chess.Board(f).legal_moves)))
    assert len(unique) >= 200, len(unique)
    return unique


FENS = _positions()


@pytest.fixture(scope="module")
def torch_net():
    path = os.path.join(HERE, "style_model.pt")
    if not os.path.exists(path):
        pytest.skip("style_model.pt not present")
    net = StylePolicyNet()
    net.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
    return net.eval()


@pytest.fixture(scope="module")
def numpy_policy():
    return NumpyStylePolicy.load(os.path.join(HERE, "style_model.npz"))


def torch_rank(net, board: chess.Board) -> dict[str, float]:
    """The pre-ADR-0015 runtime computation: masked softmax over the legal classes (queen promotions)."""
    with torch.no_grad():
        logits = net(torch.from_numpy(encode_board(board.fen())).unsqueeze(0))[0]
    mask = torch.zeros(4096, dtype=torch.bool)
    moves = [m for m in board.legal_moves if m.promotion in (None, chess.QUEEN)]
    for m in moves:
        mask[m.from_square * 64 + m.to_square] = True
    probs = torch.softmax(logits.masked_fill(~mask, float("-inf")), dim=0).numpy()
    return {m.uci(): float(probs[m.from_square * 64 + m.to_square]) for m in moves}


def test_the_positions_cover_promotions_and_endgames():
    boards = [chess.Board(f) for f in FENS]
    assert sum(any(m.promotion for m in b.legal_moves) for b in boards) >= len(PROMOTIONS)
    assert sum(len(b.piece_map()) <= 8 for b in boards) >= len(ENDGAMES)


def test_the_exported_file_matches_the_checkpoint(torch_net, numpy_policy):
    for fen in FENS[:20]:
        planes = encode_board(fen)
        with torch.no_grad():
            expected = torch_net(torch.from_numpy(planes).unsqueeze(0))[0].numpy()
        np.testing.assert_allclose(numpy_policy.logits(planes), expected, atol=1e-3, rtol=0)


@pytest.mark.parametrize("fen", FENS)
def test_numpy_ranks_like_torch(torch_net, numpy_policy, fen):
    board = chess.Board(fen)
    expected = torch_rank(torch_net, board)
    ranked = numpy_policy.rank(board)
    got = {m.uci(): p for m, p in ranked}
    assert got.keys() == expected.keys()
    for uci, p in expected.items():
        assert got[uci] == pytest.approx(p, abs=ATOL), uci
    # Top-k order: the first i moves are the same set at every cut where torch separates
    # move i from move i+1 by more than the tolerance (ties may come in either order).
    order = sorted(expected, key=expected.get, reverse=True)
    top = [m.uci() for m, _ in ranked]
    for i in range(min(TOP_K, len(order) - 1)):
        if expected[order[i]] - expected[order[i + 1]] > ATOL:
            assert set(top[: i + 1]) == set(order[: i + 1]), (i, top[:TOP_K], order[:TOP_K])
