"""How Ares moves: heavy, upright and certain. The spear is only there when it
is wanted; on the track the hands are free."""
import numpy as np

from act import both
from repertoire import AY, STAND, held

FIST = both(curl=1.0, thumb=1.0, spread=0)
SPEAR = {'hand.r': (-0.44, 1.10, 0.23), 'elbow.r': (-0.75, -0.5, -0.45), 'palm.r': (1, 0, 0.10), 'aim.r': (-0.12, 0.0, 1), 'curl.r': 0.86, 'thumb.r': 0.9, 'spear': 1}
CALM = STAND | FIST | SPEAR | {
    'hand.l': (0.45, 0.93, 0.05), 'elbow.l': (0.7, 0.1, -0.8), 'palm.l': (-0.95, 0, -0.3),
    'foot.l': (0.245, AY, 0.05), 'tilt.l': (18, 0, 0), 'foot.r': (-0.235, AY, -0.03), 'tilt.r': (-16, 0, 0), 'at': (0, 0.834, 0), 'hips': (4, 0, 0), 'chest': (-4, -4, 0), 'head': (4, 4, 0),
}


def idle(a):
    """Breathes like a bellows and looks slowly over the field."""
    L = 6.0
    w = 2 * np.pi / L

    def at(t):
        s, b = np.sin(w * t), np.sin(w * 2 * t)
        look = np.sin(w * t - 0.7) ** 3
        blink = np.exp(-(((t - 1.1) / 0.05) ** 2)) + np.exp(-(((t - 4.7) / 0.05) ** 2))
        return a.pose(CALM | {
            'at': (0.010 * s, 0.832 + 0.004 * b, 0), 'hips': (4 + 1.5 * s, 0, 1.0 * s), 'spine': (0, 1.0 * b, -1.0 * s), 'chest': (-4 - 2 * s, -4 + 1.8 * b, 0), 'head': (4 + 16 * look, 4 - 1.5 * b, 0),
            'hand.r': (-0.44, 1.10, 0.23), 'hand.l': (0.45 + 0.004 * b, 0.93 + 0.006 * b, 0.05), 'eyes': 1 - min(blink, 1), 'joy': 0,
        })

    return L, at


def victory(a):
    """Lifts the spear to the sky, then drives it into the ground."""
    high = {'hand.r': (-0.36, 1.78, 0.10), 'elbow.r': (-0.9, -0.2, 0.0), 'palm.r': (1, 0, 0.1), 'aim.r': (-0.10, 0.25, 1), 'free.r': 1}
    keys = [
        (0.0, CALM),
        (0.42, {'at': (0, 0.72, -0.02), 'hips': (0, 14, 0), 'spine': (0, 10, 0), 'chest': (-10, 8, 0), 'head': (4, -8, 0), 'hand.r': (-0.42, 1.02, 0.24), 'hand.l': (0.36, 0.98, 0.20)}),
        (0.78, high | {'at': (0, 0.885, 0.02), 'hips': (0, -4, 0), 'spine': (-2, -8, 0), 'chest': (6, -10, -4), 'head': (-10, -18, 0), 'hand.l': (0.50, 0.98, 0.08), 'elbow.l': (0.8, 0.3, -0.5)}),
        (1.35, high | {'at': (0, 0.865, 0.02), 'hand.r': (-0.36, 1.75, 0.10)}),
        (1.62, high | {'at': (0, 0.895, 0.02), 'hand.r': (-0.36, 1.84, 0.08)}),
        (1.86, SPEAR | {'at': (0, 0.70, 0.02), 'hips': (0, 14, 0), 'spine': (0, 12, 0), 'chest': (-8, 10, 0), 'head': (4, -14, 0), 'hand.r': (-0.42, 1.02, 0.30), 'hand.l': (0.52, 1.12, -0.06), 'elbow.l': (0.6, 0.2, -0.8)} | both(foot=(0.285, AY, 0.02), tilt=(20, 0, 0))),
        (2.10, {'at': (0, 0.69, 0.02)}),
        (2.75, CALM | {'chest': (-6, -8, 0), 'head': (8, -2, 0)} | both(foot=(0.265, AY, 0.01), tilt=(20, 0, 0)) | {'at': (0, 0.82, 0)}), (4.4, {}),
    ]
    return held(a, keys, lambda t: {'chest': (0, 1.6 * np.sin(t * 2.3), 0)}, 2.8)


def defeat(a):
    """Down on one knee, held up by the spear."""
    knee = {
        'at': (-0.02, 0.475, 0.0), 'hips': (6, 14, 0), 'spine': (4, 16, 0), 'chest': (6, 14, 0), 'head': (-6, 16, 0),
        'foot.l': (0.22, AY, 0.27), 'tilt.l': (8, 0, 0), 'knee.l': (0.30, 0.4, 1), 'foot.r': (-0.17, AY + 0.075, -0.40), 'tilt.r': (-4, 62, 0), 'toe.r': 52, 'knee.r': (-0.12, -0.3, 1),
        'hand.r': (-0.40, 1.34, 0.36), 'elbow.r': (-0.9, -0.3, -0.2), 'palm.r': (1, 0, 0), 'aim.r': (0, 0.42, 0.9), 'hand.l': (0.30, 0.92, 0.34), 'elbow.l': (0.9, 0, -0.3), 'palm.l': (-0.2, -1, 0), 'curl.l': 0.5, 'thumb.l': 0.4, 'aim.l': (-0.5, -0.1, 0.8),
    }
    keys = [(0.0, CALM), (0.40, {'at': (0, 0.80, -0.02), 'chest': (0, 8, 0), 'head': (0, 14, 0)}), (0.70, {'at': (-0.01, 0.66, 0.0), 'foot.r': (-0.19, AY + 0.09, -0.24), 'tilt.r': (-6, 40, 0), 'toe.r': 30, 'foot.l': (0.22, AY, 0.18), 'hand.r': (-0.42, 1.24, 0.30), 'hand.l': (0.42, 0.95, 0.24)}),
            (1.10, knee | {'at': (-0.02, 0.455, 0)}), (1.4, knee), (2.2, {'head': (4, 19, 0)}), (3.0, {'head': (-8, 18, 0)}), (3.8, {})]
    return held(a, keys, lambda t: {'chest': (0, 1.8 * np.sin(t * 2.4), 0)}, 1.5)


def select(a):
    """Calls the spear to an open hand, turns it over and plants it."""
    out = {'hand.r': (-0.58, 1.30, 0.22), 'elbow.r': (-0.7, -0.7, -0.2), 'palm.r': (0.9, 0, 0.3), 'aim.r': (-0.45, 0.1, 0.9)}
    keys = [
        (0.0, CALM | {'spear': 0, 'hand.r': (-0.45, 0.93, 0.05), 'elbow.r': (-0.7, 0.1, -0.8), 'palm.r': (0.95, 0, -0.3), 'aim.r': (0, 0, 0)}),
        (0.34, out | {'curl.r': 0.1, 'thumb.r': 0.0, 'chest': (-12, -2, 0), 'head': (-14, 0, 0), 'spear': 0}), (0.42, {'spear': 0.0}), (0.56, {'spear': 1, 'curl.r': 0.86, 'thumb.r': 0.9}),
        (0.85, {'at': (0, 0.86, 0), 'hand.r': (-0.46, 1.44, 0.24), 'chest': (-6, -8, 0), 'head': (-4, -4, 0)}),
        (1.06, SPEAR | {'at': (0, 0.79, 0), 'chest': (-8, 4, 0), 'head': (4, 0, 0), 'hand.r': (-0.44, 1.07, 0.24)}), (1.40, CALM | {'head': (8, 2, 0), 'chest': (-8, -7, 0)}), (2.8, {}),
    ]
    return held(a, keys, lambda t: {'chest': (0, 1.5 * np.sin(t * 2.3), 0), 'head': (2 * np.sin(t * 1.2), 0, 0)}, 1.5)


STYLE = {
    'run': dict(by=1.24, lean=9, elbow=20, speed=0.97, bounce=0.0, wide=11, curl=1.0),
    'sprint': dict(by=1.55, lean=20, elbow=20, speed=1.17, bounce=0.0, wide=12, curl=1.0),
    'idle': idle, 'victory': victory, 'defeat': defeat, 'select': select,
    'idle_wind': lambda t: (0.45 * np.sin(t * 2 * np.pi / 6), 0.05, -0.9 + 0.5 * np.sin(t * 2 * np.pi / 3)),
    'select_wind': lambda t: (0.3 * np.sin(t), 0.1, -0.9),
    'small': {'always': FIST},
}
