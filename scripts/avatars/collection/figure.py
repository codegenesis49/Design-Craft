"""One body: where its joints are and how its hands and feet lie.

In metres, y up, facing +z, the left side at +x. Every character has its own
numbers, so each keeps its own proportions, but the bones have the same names
and the arms and hands rest at the same angle. That lets them share movement.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.append(str(Path(__file__).parent.parent / 'ninja'))
from kit import unit  # noqa: E402

UPPER_ARM = unit([0.700, -0.714, -0.02])
FOREARM = unit([0.672, -0.722, 0.165])
ALONG = FOREARM  # along the fingers
BACK = unit(np.array([0.72, 0.69, 0.0]) - ALONG * (ALONG @ np.array([0.72, 0.69, 0.0])))  # out of the back of the hand
THUMB = unit(np.cross(ALONG, BACK))
if THUMB[2] < 0:
    THUMB = -THUMB
TOE_OUT = 0.13
FORE = np.array([np.sin(TOE_OUT), 0, np.cos(TOE_OUT)])
SIDE = np.array([np.cos(TOE_OUT), 0, -np.sin(TOE_OUT)])


def side(p, s):
    return np.asarray(p, float) * np.array([s, 1, 1])


class Figure:
    """`arm` and `hand`: lengths of the upper arm and forearm, size of the hand.
    `ball`: how far the ball of the foot is ahead of the ankle."""

    def __init__(self, name, *, hips, spine, chest, neck, head, shoulder, arm, hand, hip, knee, ankle, ball=0.11, head_back=0.0, digits=4):
        self.name = name
        v = lambda *p: np.array(p, float)
        self.HIPS, self.SPINE, self.CHEST = v(0, hips, 0), v(0, spine, 0), v(0, chest, 0)
        self.NECK, self.HEAD = v(0, neck, -0.010 + head_back), v(0, head, -0.004 + head_back)
        self.SHOULDER = v(*shoulder)
        self.COLLAR = self.SHOULDER * [0.27, 1, 1] + [0, 0.02, 0]
        self.ELBOW = self.SHOULDER + arm[0] * UPPER_ARM
        self.WRIST = self.ELBOW + arm[1] * FOREARM
        self.HIP, self.KNEE, self.ANKLE = v(*hip), v(*knee), v(*ankle)
        self.BALL = v(self.ANKLE[0], 0.038, self.ANKLE[2]) + FORE * ball
        self.size = hand
        self.digits = digits

    # ---- Hands
    def h(self, a, b, t):
        """A place in the left hand: along, out of the back, towards the thumb."""
        return self.WRIST + (ALONG * a + BACK * b + THUMB * t) * self.size

    @property
    def fingers(self):
        """name, start, place across, length, thickness, how it fans out."""
        if self.digits == 3:  # a paw
            return [('index', 0.080, 0.036, 0.052, 0.0235, 0.16), ('middle', 0.086, 0.0, 0.054, 0.0245, 0.0), ('little', 0.078, -0.036, 0.048, 0.0230, -0.18)]
        return [('index', 0.092, 0.033, 0.078, 0.0138, 0.09), ('middle', 0.096, 0.011, 0.085, 0.0142, 0.02), ('ring', 0.092, -0.011, 0.078, 0.0137, -0.05), ('little', 0.084, -0.032, 0.062, 0.0124, -0.13)]

    def finger_line(self, base, t, length, fan):
        p, bend, out = self.h(base, 0.001, t), 0.12, []
        out.append(p)
        for part, turn in ((0.42, 0.16), (0.32, 0.26), (0.26, 0.22)):
            d = unit(ALONG * np.cos(bend) - BACK * np.sin(bend) + THUMB * fan)
            p = p + d * length * self.size / 1.2 * part * 1.2
            out.append(p)
            bend += turn
        return np.array(out)

    def thumb_line(self):
        k = self.size
        a = self.h(0.028, -0.008, 0.032)
        b = a + unit(ALONG * 0.62 - BACK * 0.28 + THUMB * 0.72) * 0.044 * k
        c = b + unit(ALONG * 0.86 - BACK * 0.30 + THUMB * 0.36) * 0.035 * k
        return np.array([a, b, c, c + unit(ALONG * 0.95 - BACK * 0.32 + THUMB * 0.12) * 0.026 * k])

    # ---- Feet
    def foot(self, x, y, z):
        """A place by the left foot: across, up from the floor, forward."""
        return np.array([self.ANKLE[0], 0, self.ANKLE[2]]) + SIDE * x + np.array([0, 1, 0]) * y + FORE * z

    def in_foot(self, p):
        q = p - self.foot(0, 0, 0)
        return q @ SIDE, q[:, 1], q @ FORE

    def along(self, a, b, t):
        return a + (b - a) * t
