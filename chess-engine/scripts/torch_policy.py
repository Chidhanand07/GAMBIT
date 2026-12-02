"""
DEV ONLY: the MAVERICK network in PyTorch, for training and for exporting the weights
(scripts/export_style_model.py). The engine never imports this module at runtime and
torch is not in requirements.txt (ADR 0015). The runtime forward pass is
style_policy.NumpyStylePolicy, kept equal to this one by tests/test_style_policy_equivalence.py.
"""

import torch
import torch.nn as nn

from model import NUM_MOVE_CLASSES


class StylePolicyNet(nn.Module):
    """
    Small CNN policy network: board position -> move-class logits.

    Architecture: a handful of conv blocks over the 13x8x8 input, then a
    fully-connected head producing 4096 logits (one per from/to square pair).
    Deliberately compact — this is sized for fine-tuning on thousands of
    positions on a laptop GPU (M1 MPS), not for training from scratch on
    millions of positions like a full engine would need.
    """

    def __init__(self, in_channels=13, num_classes=NUM_MOVE_CLASSES):
        super().__init__()
        self.conv = nn.Sequential(
            nn.Conv2d(in_channels, 64, kernel_size=3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
            nn.Conv2d(64, 128, kernel_size=3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
            nn.Conv2d(128, 128, kernel_size=3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
        )
        self.head = nn.Sequential(
            nn.Flatten(),
            nn.Linear(128 * 8 * 8, 512),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(512, num_classes),
        )

    def forward(self, x):
        x = self.conv(x)
        return self.head(x)  # raw logits, shape (batch, 4096)


def get_device():
    """Prefer Apple MPS (M1/M2 GPU), fall back to CUDA, then CPU."""
    if torch.backends.mps.is_available():
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")
