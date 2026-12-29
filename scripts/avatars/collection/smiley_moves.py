"""How Smiley moves: light, bouncy and pleased about everything."""
import numpy as np

from act import both, flip
from repertoire import AY, AZ, STAND, held

EASY = STAND | both(foot=(0.200, AY, AZ), tilt=(12, 0, 0), hand=(0.44, 0.96, 0.10), elbow=(0.8, 0, -0.6), palm=(-0.7, -0.6, 0), curl=0.30, thumb=0.2, spread=4)
GLAD, LOOK = {'eyes': 0, 'joy': 1}, {'eyes': 1, 'joy': 0}
WAVE = {'hand.r': (-0.72, 1.44, 0.16), 'elbow.r': (-0.6, -0.8, -0.1), 'palm.r': (0, 0, 1), 'aim.r': (-0.25, 1, 0), 'curl.r': 0.05, 'thumb.r': 0.0, 'spread.r': 9}


def idle(a):
    """Bobs up and down and tips the head from side to side."""
    L = 4.0
    w = 2 * np.pi / L

    def at(t):
        s, b = np.sin(w * t), np.cos(w * 4 * t)
        blink = float(np.exp(-(((t - 1.3) / 0.06) ** 2)) + np.exp(-(((t - 3.1) / 0.06) ** 2)))
        return a.pose(EASY | {
            'at': (0.018 * s, 0.832 + 0.013 * b, 0), 'hips': (4 * s, 0, 3 * s), 'spine': (0, 1 + 1.0 * b, -2.5 * s), 'chest': (-3 * s, 1.5 * b, -1.5 * s), 'head': (7 * s, -2 - 1.5 * b, 6 * np.sin(w * t - 0.4)),
            'hand.l': (0.44, 0.96 + 0.018 * b, 0.10 + 0.02 * s), 'hand.r': (-0.44, 0.96 + 0.018 * b, 0.10 - 0.02 * s), 'eyes': 1 - blink, 'joy': blink, 'brow': 0.3 + 0.3 * s,
        })

    return L, at


def victory(a):
    """Three hops with the arms out, a spin in the air and a big ta-da."""
    low = EASY | GLAD | {'at': (0, 0.70, -0.02), 'hips': (0, 14, 0), 'chest': (0, 8, 0), 'head': (0, -10, 0)} | both(hand=(0.42, 0.94, -0.14))
    high = {'at': (0, 1.12, 0), 'hips': (0, 0, 0), 'chest': (0, -5, 0), 'head': (0, -8, 0)} | both(foot=(0.27, 0.40, -0.10), tilt=(12, 34, 0), hand=(0.74, 1.42, 0.10), elbow=(0.5, -0.6, -0.3), palm=(0, 0, 1), aim=(0.6, 0.7, 0), curl=0.05, spread=9)
    keys, t = [(0.0, EASY | LOOK), (0.22, low)], 0.22
    for i in range(3):
        side = {'head': ((-12, 12, 0)[i], -8, (9, -9, 0)[i])}
        keys += [(t + 0.22, high | side), (t + 0.44, low | {'at': (0, 0.74, -0.01)})]
        t += 0.44
    keys += [(t + 0.12, low | {'at': (0, 0.62, -0.03)}), (t + 0.42, high | {'at': (0, 1.34, 0), 'whirl': 180} | both(hand=(0.34, 1.10, 0.26), foot=(0.16, 0.60, -0.10))), (t + 0.72, low | {'whirl': 360}),
             (t + 0.98, EASY | GLAD | {'whirl': 360, 'at': (0, 0.835, 0.02), 'chest': (0, -7, 0), 'head': (0, -10, 5), 'brow': 1} | both(foot=(0.255, AY, 0.02), tilt=(18, 0, 0), hand=(0.76, 1.30, 0.20), elbow=(0.6, -0.8, 0), palm=(0, 0.2, 1), aim=(0.7, 0.6, 0.2), curl=0.05, spread=9)), (t + 1.6, LOOK), (t + 2.6, GLAD), (t + 3.2, LOOK)]
    e = t + 0.98
    return held(a, keys, lambda u: {'head': (0, 0, 6 * np.sin((u - e) * 5)), 'at': (0, 0.012 * np.sin((u - e) * 10), 0)}, e)


def defeat(a):
    """The smile goes. It slumps, sighs, and nearly smiles again."""
    slump = {'at': (0, 0.765, -0.02), 'hips': (0, 6, 0), 'spine': (0, 14, 0), 'chest': (0, 13, 0), 'head': (0, 16, 0), 'mouth': 0, 'glum': 1, 'brow': 0.2} | both(hand=(0.36, 0.86, 0.22), elbow=(0.8, 0.2, -0.5), palm=(-0.9, 0, -0.3), aim=(0, -1, 0.2), curl=0.25, spread=0, collar=(4, -4))
    keys = [(0.0, EASY | LOOK), (0.30, {'at': (0, 0.87, 0), 'chest': (0, -5, 0), 'head': (0, -10, 0), 'brow': 1}), (0.42, {'mouth': 0, 'glum': 1}), (1.0, slump), (1.6, {'chest': (0, 8, 0), 'at': (0, 0.785, -0.02), 'head': (0, 12, 0)}), (2.1, slump), (2.6, {'head': (-14, 14, 4)}), (3.2, {'head': (12, 14, -4)}), (3.9, {'head': (0, 14, 0)})]
    return held(a, keys, lambda t: {'chest': (0, 1.6 * np.sin(t * 2.2), 0)}, 1.6)


def select(a):
    """Hops round to face you and waves."""
    keys = [(0.0, EASY | GLAD | {'whirl': -150, 'at': (0, 0.72, 0)}), (0.26, {'at': (0, 1.12, 0), 'whirl': -60} | both(foot=(0.20, 0.42, -0.10), tilt=(8, 30, 0), hand=(0.60, 1.20, 0.14))), (0.52, EASY | {'at': (0, 0.71, 0), 'whirl': 0, 'head': (0, 8, 0)}), (0.80, WAVE | LOOK | {'at': (0.02, 0.845, 0), 'head': (4, -4, 10), 'brow': 1})]
    for i in range(3):
        keys += [(1.02 + i * 0.44, {'aim.r': (0.30, 1, 0), 'hand.r': (-0.66, 1.46, 0.16)}), (1.24 + i * 0.44, {'aim.r': (-0.45, 1, 0), 'hand.r': (-0.76, 1.42, 0.16)})]
    keys += [(2.5, EASY | {'brow': 0.5, 'head': (0, -2, 0)}), (3.0, {})]
    return held(a, keys, lambda t: {'head': (0, 0, 4 * np.sin(t * 3)), 'at': (0, 0.008 * np.sin(t * 6), 0)}, 2.4)


STYLE = {
    'run': dict(by=1.18, lean=5, elbow=14, speed=0.98, bounce=0.05, sway=5, wide=14, head=0.25, curl=0.5, face={'brow': 0.5}),
    'sprint': dict(by=1.48, lean=14, elbow=16, speed=1.18, bounce=0.055, sway=4, wide=18, head=0.25, curl=0.4, face={'eyes': 0, 'joy': 1}),
    'idle': idle, 'victory': victory, 'defeat': defeat, 'select': select,
}
