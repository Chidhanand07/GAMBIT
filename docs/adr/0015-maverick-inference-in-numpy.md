# 0015. MAVERICK inference runs in numpy; torch is dev-only

- Status: accepted
- Date: 2026-12-03
- PR: fix/engine-memory

## Context

The baseline (ADR 0014) at pool size 1 peaked at about 398 MiB in every scenario, 386 MiB of it
anonymous memory. The torch runtime was most of it, loaded to run one small CNN: 3×(conv 3×3 +
BatchNorm + ReLU), then 8192→512→4096, about 6.4 M parameters, 26 MB float32.

The candidate backends were measured in the same harness: import, load, 50 inferences, fresh
process, macOS arm64.

| Backend | Memory above numpy + python-chess |
|---|---|
| numpy (this ADR) | +27 MB (the weights) |
| onnxruntime (1 thread, no CPU arena) | +74 MB |
| torch (1 thread) | +214 MB |

## Decision

- **Interface.** `style_policy.StylePolicy` has one method, `rank(board) -> [(move, prob)]`:
  legal moves without under-promotions, best first. `style_engine.py` and
  `computer_engine.py` use only this interface.
- **Backend.** `NumpyStylePolicy` runs the forward pass with im2col convolutions and dense
  matmuls in float32. BatchNorm is folded into the conv weights at export.
- **Weights.**
  - The runtime file is `style_model.npz`, float32 arrays plus a `format_version`, loaded
    with `allow_pickle=False`.
  - The torch checkpoint `style_model.pt` stays in git as the training artifact. It is
    excluded from the image by `.dockerignore`.
  - `MAVERICK_MODEL_URL` and `MAVERICK_MODEL_SHA256` now refer to the `.npz`. The download and
    SHA-256 check (`services/model_store.py`) are unchanged.
- **Dev-only torch.**
  - The torch network (`scripts/torch_policy.py`), the export (`scripts/export_style_model.py`)
    and torch itself (`requirements-dev.txt`) are dev-only.
  - A test fails if importing `main` imports torch.
- **Equivalence.** `tests/test_style_policy_equivalence.py` covers 226 fixed positions:
  openings, middlegames, endgames and promotions. Per-move probabilities must match torch within
  1e-4, and so must the top-5 order wherever torch separates two moves by more than 1e-4.
  - Measured: logits differ by at most 7.6e-6.
  - The test skips without torch; CI installs the dev requirements, so it runs there.
- **Why numpy over ONNX.** It uses the least memory, adds no dependency (numpy was already
  required) and its file format is simpler. If the network grows, onnxruntime is the next
  backend behind the same interface.

## Consequences

- Retraining needs one extra step: `python scripts/export_style_model.py`. Then commit
  `style_model.npz`, or update the SHA-256 if it is hosted.
- `get_style_move(top_k<=0)` now answers "no candidates" (422) instead of a torch error (500).
