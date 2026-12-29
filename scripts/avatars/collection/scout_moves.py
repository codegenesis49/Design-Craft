"""How Scout moves: relaxed, hands in pockets, and then very quick."""
import numpy as np

import motion as ref
from act import both, flip
from repertoire import AY, AZ, RUNNING, STAND, held
from scout import F, K

LOOK, SMILE = {'eyes': 1, 'joy': 0}, {'eyes': 0, 'joy': 1}
# In the pockets, where the model had them: worked back from this body to the
# ordinary one that poses are written for.
_reach = (np.linalg.norm(F.ELBOW - F.SHOULDER) + np.linalg.norm(F.WRIST - F.ELBOW)) / (ref.ARM1 + ref.ARM2)
IN = tuple(ref.SHOULDER + (np.array([0.62, 3.04, 0.36]) * K - F.SHOULDER) / _reach)
POCKETS = both(hand=IN, elbow=(1, -0.15, -0.35), palm=(0, 0, -1), aim=(-0.75, -0.55, -0.25), curl=0.75, thumb=0.7, free=1)
OUT = {'free.l': 0, 'free.r': 0}
COOL = STAND | LOOK | POCKETS | both(foot=(0.175, AY, AZ), tilt=(9, 0, 0)) | {'at': (0, 0.842, 0), 'head': (0, 0, 0)}
CAP = {'hand.r': (-0.17, 1.66, 0.30), 'elbow.r': (-1, -0.25, 0.1), 'palm.r': (0.5, -0.2, -0.8), 'aim.r': (0.55, 0.8, 0.1), 'curl.r': (0.05, 0.15, 0.8, 0.9), 'thumb.r': 0.6, 'free.r': 1}


def idle(a):
    """Shifts his weight, looks one way and then the other."""
    L = 6.0
    w = 2 * np.pi / L

    def at(t):
        s, b = np.sin(w * t), np.sin(w * 3 * t)
        look = np.tanh(2.4 * np.sin(w * t - 0.5))
        blink = float(sum(np.exp(-(((t - k) / 0.055) ** 2)) for k in (1.1, 3.4, 4.9)))
        return a.pose(COOL | {
            'at': (0.024 * s, 0.838 + 0.005 * b, 0), 'hips': (3 * s, 0, 2.6 * s), 'spine': (0, -1, -2 * s), 'chest': (-2 * s, 1.0 * b - 1, -1.6 * s), 'head': (15 * look, -1 + 1.0 * b, 2.5 * look),
            'collar.l': (0, 1.4 * b), 'collar.r': (0, 1.4 * b), 'eyes': 1 - min(1, blink), 'joy': min(1, blink), 'brow': 0.25 * look,
        })

    return L, at


# The leaf storm. The games hide him from GONE to BACK (`leaves.ts` knows the
# same times), so what he does in between is never seen.
GONE, BACK, DOWN = 1.55, 2.15, 2.40


def victory(a):
    """Leaf storm: gathers it, spins, is gone in a whirl of leaves, and drops
    back in out of nowhere."""
    gather = COOL | OUT | {'at': (0, 0.66, -0.03), 'hips': (-28, 18, 0), 'spine': (-10, 12, 0), 'chest': (-18, 10, 0), 'head': (26, -20, 0), 'frown': 1} | both(foot=(0.26, AY, 0.02), tilt=(16, 0, 0), collar=(0, 0), curl=0.15, thumb=0.1, spread=8) | {
        'hand.l': (0.10, 0.82, 0.42), 'elbow.l': (0.8, -0.2, 0.1), 'palm.l': (0, 1, 0), 'aim.l': (-0.5, 0, 0.5), 'hand.r': (-0.60, 0.86, -0.06), 'elbow.r': (-0.5, 0.3, -0.8), 'palm.r': (0, 1, 0), 'aim.r': (-0.8, -0.1, 0.2)}
    whirl = COOL | OUT | {'at': (0, 0.87, 0), 'chest': (0, -5, 0), 'head': (0, -8, 0)} | both(hand=(0.66, 1.34, 0.04), elbow=(0.3, -0.7, -0.5), palm=(0, 1, 0), aim=(0.9, 0.25, 0), curl=0.05, spread=8, thumb=0.1) | {
        'foot.l': (0.07, AY + 0.05, 0.02), 'tilt.l': (4, 32, 0), 'toe.l': 32, 'foot.r': (-0.12, AY + 0.24, 0.08), 'tilt.r': (-6, 18, 0), 'knee.r': (-0.4, 0, 1)}
    fall = COOL | OUT | {'at': (0, 1.45, 0), 'whirl': 720, 'hips': (0, 10, 0), 'spine': (0, 8, 0), 'chest': (0, 6, 0), 'head': (0, -16, 0)} | both(foot=(0.22, 0.58, 0.10), tilt=(8, 14, 0), knee=(0.4, 0.2, 1), hand=(0.56, 1.42, -0.02), elbow=(0.6, -0.4, -0.6), palm=(0, -1, 0), curl=0.2, spread=6)
    land = COOL | OUT | {'at': (0, 0.44, 0.0), 'whirl': 720, 'hips': (0, 30, 0), 'spine': (0, 14, 0), 'chest': (10, 10, 0), 'head': (-8, -46, 0), 'frown': 1, 'foot.l': (0.24, AY, 0.20), 'tilt.l': (18, 0, 0), 'foot.r': (-0.26, AY + 0.07, -0.20), 'tilt.r': (-20, 42, 0), 'toe.r': 40, 'knee.r': (-0.5, 0, 1), 'knee.l': (0.5, 0, 1),
        'hand.r': (-0.24, 0.70, 0.46), 'elbow.r': (-1, 0.1, 0), 'palm.r': (0, -1, 0), 'aim.r': (0.1, -0.2, 1), 'curl.r': 0.1, 'spread.r': 8, 'hand.l': (0.60, 1.20, -0.30), 'elbow.l': (0.6, -0.1, -0.8), 'palm.l': (0, -1, 0), 'aim.l': (0.6, 0.3, -0.6), 'curl.l': 0.15, 'spread.l': 6}
    tall = COOL | OUT | {'whirl': 720, 'at': (0, 0.845, 0), 'hips': (-10, 0, 0), 'chest': (-6, -5, 0), 'head': (14, -4, 4), 'brow': 1} | both(foot=(0.22, AY, 0.0), tilt=(14, 0, 0)) | {'hand.r': (-0.34, 1.34, 0.44), 'elbow.r': (-0.7, -0.7, 0), 'palm.r': (1, 0, 0.1), 'aim.r': (0, 0.05, 1), 'curl.r': 1.0, 'thumb.r': 0.0, 'spread.r': 0, 'hand.l': IN, 'free.l': 1, 'elbow.l': (1, -0.15, -0.35), 'palm.l': (0, 0, -1), 'aim.l': (-0.75, -0.55, -0.25), 'curl.l': 0.75}
    keys = [(0.0, COOL), (0.42, gather), (0.60, gather | {'at': (0, 0.63, -0.03)}), (0.88, whirl | {'whirl': 60}), (GONE, whirl | {'whirl': 720, 'at': (0, 0.90, 0)}), (GONE + 0.2, fall), (BACK, fall), (DOWN, land), (2.62, land | {'at': (0, 0.42, 0)}), (3.10, tall), (3.45, {'head': (14, 4, 4)} | SMILE), (3.75, {'head': (14, -4, 4)} | LOOK), (4.2, {}), (4.8, COOL | {'whirl': 720})]
    return held(a, keys, lambda t: {}, 9)


def defeat(a):
    """Pulls the cap down over his eyes, shakes his head and scuffs the ground."""
    slump = COOL | {'at': (0, 0.815, -0.01), 'hips': (0, 4, 0), 'spine': (0, 12, 0), 'chest': (0, 11, 0), 'head': (0, 20, 0), 'brow': 0.3, 'collar.l': (5, -4), 'collar.r': (5, -4)}
    tug = slump | CAP | {'hand.r': (-0.10, 1.58, 0.38), 'aim.r': (0.6, 0.6, -0.1), 'curl.r': 0.5}
    scuff = lambda z, up: {'foot.r': (-0.17, AY + up, z), 'tilt.r': (-6, 18 + z * 40, 0), 'knee.r': (-0.2, 0, 1)}
    keys = [(0.0, COOL), (0.35, {'at': (0, 0.855, 0), 'chest': (0, -5, 0), 'head': (0, -12, 0), 'brow': 1}), (0.95, tug), (1.25, tug | {'head': (0, 26, 0)}), (1.75, slump | {'head': (0, 24, 0)}), (2.05, {'head': (-14, 22, 0)}), (2.35, {'head': (14, 22, 0)}), (2.65, {'head': (-8, 22, 0)}),
            (2.95, {'head': (0, 24, 0)} | scuff(-0.10, 0.05)), (3.15, scuff(0.20, 0.05)), (3.45, scuff(-0.06, 0.05)), (3.65, scuff(0.24, 0.07)), (4.1, slump)]
    return held(a, keys, lambda t: {'chest': (0, 1.4 * np.sin(t * 2.0), 0)}, 4.0)


def select(a):
    """Drops in, looks up from under the cap, and gives two fingers off it."""
    keys = [(0.0, COOL | {'at': (0, 0.70, -0.02), 'spine': (0, 14, 0), 'chest': (0, 10, 0), 'head': (0, 22, 0), 'whirl': -60}), (0.45, COOL | {'whirl': 0, 'head': (0, 12, 0)}), (0.95, COOL | CAP | {'head': (8, 2, 4)}), (1.25, COOL | CAP | {'head': (8, -2, 4)} | SMILE),
            (1.50, COOL | CAP | LOOK | {'hand.r': (-0.46, 1.72, 0.40), 'aim.r': (-0.15, 0.95, 0.35), 'palm.r': (0.3, 0, 0.9), 'elbow.r': (-0.8, -0.6, 0), 'curl.r': (0.0, 0.0, 0.8, 0.9), 'head': (4, -4, 6), 'brow': 1}), (1.95, {}), (2.5, COOL)]
    return held(a, keys, lambda t: {'chest': (0, 1.0 * np.sin(t * 2.2), 0)}, 2.5)


STYLE = {
    'run': dict(by=1.10, lean=9, elbow=20, speed=1.0, bounce=0.02, sway=2, wide=8, head=0.35, curl=0.65),
    'sprint': dict(by=1.40, lean=19, elbow=20, speed=1.20, bounce=0.02, sway=2, wide=10, head=0.30, curl=0.3, face={'frown': 1}),
    'idle': idle, 'victory': victory, 'defeat': defeat, 'select': select,
}
