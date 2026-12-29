"""Where the joints are. In metres, y up, facing +z. The left side is +x."""
import numpy as np

TALL = 1.9
HIPS = np.array([0, 0.90, 0.0])
SPINE = np.array([0, 1.00, 0.0])
CHEST = np.array([0, 1.15, 0.0])
NECK = np.array([0, 1.375, -0.010])
HEAD = np.array([0, 1.445, -0.004])
COLLAR = np.array([0.06, 1.315, -0.004])
SHOULDER = np.array([0.222, 1.292, -0.006])
ELBOW = SHOULDER + 0.255 * np.array([0.700, -0.714, -0.02])
WRIST = ELBOW + 0.235 * np.array([0.672, -0.722, 0.165])
HAND = 0.6720 * np.array([1, 0, 0]) - 0.722 * np.array([0, 1, 0]) + 0.165 * np.array([0, 0, 1])
HIP = np.array([0.100, 0.872, 0.0])
KNEE = np.array([0.140, 0.490, 0.016])
ANKLE = np.array([0.168, 0.125, -0.012])
BALL = np.array([0.186, 0.040, 0.105])


def side(p, s):
    return np.asarray(p, float) * np.array([s, 1, 1])


# The figure is modelled a little long and then settled to the stocky build of
# the artwork: everything below the neck is shorter, and the whole is made
# 1.9 metres tall again.
SHORT = 0.90
AGAIN = TALL / (TALL - (1 - SHORT) * 1.335)


def settle(p):
    p = np.array(p, float)
    y = p[..., 1]
    p[..., 1] = np.where(y < 1.335, y * SHORT, y - (1 - SHORT) * 1.335)
    return p * AGAIN


def settle_way(p, d, r=0.05):
    """What a direction at `p` becomes."""
    v = settle(np.asarray(p) + np.asarray(d) * r) - settle(p)
    return v / np.linalg.norm(v)
