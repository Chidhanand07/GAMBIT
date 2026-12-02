"""
DEV ONLY (needs torch: pip install -r requirements-dev.txt). One-off export of the
MAVERICK weights from the training checkpoint to the runtime format (ADR 0015).

    python scripts/export_style_model.py                       # style_model.pt -> style_model.npz
    python scripts/export_style_model.py --onnx style_model.onnx   # also an ONNX copy (comparison only)

The .npz holds float32 arrays only (loaded with allow_pickle=False). BatchNorm is folded
into the preceding conv (eval mode: running statistics), so the runtime needs no BN:
    w' = w * gamma / sqrt(var + eps)        b' = (b - mean) * gamma / sqrt(var + eps) + beta
Then print the SHA-256 for MAVERICK_MODEL_SHA256: `shasum -a 256 style_model.npz`.
"""

from __future__ import annotations

import argparse
import os
import sys

import numpy as np
import torch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from scripts.torch_policy import StylePolicyNet  # noqa: E402
from style_policy import CONV_LAYERS, FORMAT_VERSION  # noqa: E402

# Indices inside StylePolicyNet.conv / .head (nn.Sequential).
CONV_INDEX = (0, 3, 6)
BN_INDEX = (1, 4, 7)
FC1_INDEX, FC2_INDEX = 1, 4


def load_net(checkpoint: str) -> StylePolicyNet:
    net = StylePolicyNet()
    # weights_only: the checkpoint must be plain tensors, never pickled code.
    net.load_state_dict(torch.load(checkpoint, map_location="cpu", weights_only=True))
    return net.eval()


def _fold(conv: torch.nn.Conv2d, bn: torch.nn.BatchNorm2d) -> tuple[np.ndarray, np.ndarray]:
    scale = bn.weight.detach().double() / torch.sqrt(bn.running_var.double() + bn.eps)
    weight = conv.weight.detach().double() * scale[:, None, None, None]
    bias = (conv.bias.detach().double() - bn.running_mean.double()) * scale + bn.bias.detach().double()
    return weight.float().numpy(), bias.float().numpy()


def folded_weights(net: StylePolicyNet) -> dict[str, np.ndarray]:
    arrays: dict[str, np.ndarray] = {"format_version": np.array(FORMAT_VERSION)}
    for i in range(CONV_LAYERS):
        arrays[f"conv{i}.weight"], arrays[f"conv{i}.bias"] = _fold(net.conv[CONV_INDEX[i]], net.conv[BN_INDEX[i]])
    for name, index in (("fc1", FC1_INDEX), ("fc2", FC2_INDEX)):
        layer = net.head[index]
        arrays[f"{name}.weight"] = layer.weight.detach().float().numpy()
        arrays[f"{name}.bias"] = layer.bias.detach().float().numpy()
    return arrays


def export_onnx(net: StylePolicyNet, path: str) -> None:
    dummy = torch.zeros(1, 13, 8, 8)
    torch.onnx.export(net, (dummy,), path, input_names=["board"], output_names=["logits"], dynamo=False)


def main(argv: list[str]) -> int:
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--checkpoint", default=os.path.join(here, "style_model.pt"))
    p.add_argument("--out", default=os.path.join(here, "style_model.npz"))
    p.add_argument("--onnx", help="also write an ONNX export here (for comparison; not used at runtime)")
    args = p.parse_args(argv)
    net = load_net(args.checkpoint)
    np.savez(args.out, **folded_weights(net))
    print(f"wrote {args.out}")
    if args.onnx:
        export_onnx(net, args.onnx)
        print(f"wrote {args.onnx}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
