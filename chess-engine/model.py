"""
Model architecture + board/move encoding for the "plays like me" chess bot.

INPUT REPRESENTATION:
  A chess position (FEN) is encoded as a 13 x 8 x 8 tensor:
    - 12 planes: one per (piece type x color) — where each piece currently sits
    - 1 plane: whose turn it is (all 1s if white to move, all 0s if black)

OUTPUT REPRESENTATION:
  A simplified move space of size 4096 = 64 (from-square) x 64 (to-square).
  Promotions are treated as always-queen for this move-index scheme (the vast
  majority of real promotions are to queen anyway); under-promotions are rare
  enough in real games that we don't dedicate output classes to them here.

This module is runtime code and imports no torch (ADR 0015). The network
definition used for training and export is dev-only: scripts/torch_policy.py.
Inference runs in numpy: style_policy.py.
"""

import chess
import numpy as np

NUM_MOVE_CLASSES = 64 * 64  # from_square * 64 + to_square


def encode_board(fen: str) -> np.ndarray:
    """FEN -> 13x8x8 float32 tensor."""
    board = chess.Board(fen)
    planes = np.zeros((13, 8, 8), dtype=np.float32)

    piece_to_plane = {
        (chess.PAWN, chess.WHITE): 0,
        (chess.KNIGHT, chess.WHITE): 1,
        (chess.BISHOP, chess.WHITE): 2,
        (chess.ROOK, chess.WHITE): 3,
        (chess.QUEEN, chess.WHITE): 4,
        (chess.KING, chess.WHITE): 5,
        (chess.PAWN, chess.BLACK): 6,
        (chess.KNIGHT, chess.BLACK): 7,
        (chess.BISHOP, chess.BLACK): 8,
        (chess.ROOK, chess.BLACK): 9,
        (chess.QUEEN, chess.BLACK): 10,
        (chess.KING, chess.BLACK): 11,
    }

    for square, piece in board.piece_map().items():
        plane_idx = piece_to_plane[(piece.piece_type, piece.color)]
        row, col = divmod(square, 8)
        planes[plane_idx, row, col] = 1.0

    if board.turn == chess.WHITE:
        planes[12, :, :] = 1.0

    return planes


def move_to_index(move_uci: str) -> int:
    """UCI move string (e.g. 'e2e4', 'e7e8q') -> integer class index 0..4095."""
    move = chess.Move.from_uci(move_uci)
    return move.from_square * 64 + move.to_square


def index_to_from_to(index: int):
    """Inverse of move_to_index — returns (from_square, to_square)."""
    return divmod(index, 64)


def legal_move_mask(fen: str) -> np.ndarray:
    """
    Boolean mask of length 4096: True for classes that correspond to at least
    one legal move in this position. Used at inference time to zero out
    illegal moves before sampling, and optionally during training.
    """
    board = chess.Board(fen)
    mask = np.zeros(NUM_MOVE_CLASSES, dtype=bool)
    for move in board.legal_moves:
        mask[move_to_index(move.uci())] = True
    return mask
