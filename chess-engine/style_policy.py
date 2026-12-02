"""
MAVERICK inference behind one small interface (ADR 0015).

`StylePolicy.rank(board)` answers the legal moves of `board` with the network's
probability for each, best first. Callers (style_engine.py, computer_engine.py) only
see that interface, so the backend can change without touching them.

The backend here is `NumpyStylePolicy`: a pure-numpy forward pass of the network in
scripts/torch_policy.py (3 conv + BatchNorm + ReLU blocks, then 8192 -> 512 -> 4096).
BatchNorm is folded into the conv weights at export (scripts/export_style_model.py),
so inference is three im2col matmuls and two dense layers in float32. No torch at
runtime: torch alone was ~250 MB of the engine's 512 MB budget.

Move space (model.py): class = from_square * 64 + to_square; a promotion's class is
its queen promotion, so under-promotions are left out of the ranking.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Protocol

import chess
import numpy as np

from model import NUM_MOVE_CLASSES, encode_board

FORMAT_VERSION = 1
CONV_LAYERS = 3
BOARD = 8
KERNEL = 3

RankedMoves = list[tuple[chess.Move, float]]


class StylePolicy(Protocol):
    def rank(self, board: chess.Board) -> RankedMoves:
        """Legal moves (no under-promotions) with their probability, highest first; [] when none."""
        ...


def _relu(x: np.ndarray) -> np.ndarray:
    return np.maximum(x, 0.0, out=x)


def _conv3x3(x: np.ndarray, weight: np.ndarray, bias: np.ndarray) -> np.ndarray:
    """3x3 convolution, stride 1, zero padding 1, over an (C, 8, 8) board -> (O, 8, 8)."""
    channels = x.shape[0]
    padded = np.pad(x, ((0, 0), (1, 1), (1, 1)))
    # (C, 8, 8, 3, 3) windows -> (C, 3, 3, 8, 8) -> (C*9, 64), the order weight.reshape(O, C*9) uses.
    windows = np.lib.stride_tricks.sliding_window_view(padded, (KERNEL, KERNEL), axis=(1, 2))
    patches = windows.transpose(0, 3, 4, 1, 2).reshape(channels * KERNEL * KERNEL, BOARD * BOARD)
    out = weight.reshape(weight.shape[0], -1) @ patches
    out += bias[:, None]
    return out.reshape(weight.shape[0], BOARD, BOARD)


def _layer(weights: Mapping[str, np.ndarray], name: str) -> tuple[np.ndarray, np.ndarray]:
    return (
        np.ascontiguousarray(weights[f"{name}.weight"], dtype=np.float32),
        np.ascontiguousarray(weights[f"{name}.bias"], dtype=np.float32),
    )


class NumpyStylePolicy:
    """The style network's forward pass in numpy. Holds only the weights (~26 MB float32)."""

    def __init__(self, weights: Mapping[str, np.ndarray]):
        self._conv = [_layer(weights, f"conv{i}") for i in range(CONV_LAYERS)]
        self._fc1 = _layer(weights, "fc1")
        self._fc2 = _layer(weights, "fc2")
        if self._fc2[0].shape[0] != NUM_MOVE_CLASSES:
            raise ValueError(f"fc2 has {self._fc2[0].shape[0]} outputs, expected {NUM_MOVE_CLASSES}")

    @classmethod
    def load(cls, path: str) -> NumpyStylePolicy:
        """Read an exported .npz. allow_pickle=False: the file holds arrays only, never code."""
        with np.load(path, allow_pickle=False) as data:
            version = int(data["format_version"]) if "format_version" in data else -1
            if version != FORMAT_VERSION:
                raise ValueError(f"{path}: format_version {version}, expected {FORMAT_VERSION}")
            return cls({name: data[name] for name in data.files})

    def logits(self, planes: np.ndarray) -> np.ndarray:
        """(13, 8, 8) encoded board -> (4096,) raw logits. Allocates per call; nothing is cached."""
        x = np.asarray(planes, dtype=np.float32)
        for weight, bias in self._conv:
            x = _relu(_conv3x3(x, weight, bias))
        hidden = _relu(self._fc1[0] @ x.reshape(-1) + self._fc1[1])
        return self._fc2[0] @ hidden + self._fc2[1]

    def rank(self, board: chess.Board) -> RankedMoves:
        moves = [m for m in board.legal_moves if m.promotion in (None, chess.QUEEN)]
        if not moves:
            return []
        classes = np.fromiter((m.from_square * 64 + m.to_square for m in moves), dtype=np.int64, count=len(moves))
        chosen = self.logits(encode_board(board.fen()))[classes].astype(np.float64)
        chosen = np.exp(chosen - chosen.max())
        probs = chosen / chosen.sum()
        ranked = list(zip(moves, (float(p) for p in probs), strict=True))
        # Stable: equal probabilities keep python-chess's legal-move order.
        ranked.sort(key=lambda t: t[1], reverse=True)
        return ranked
