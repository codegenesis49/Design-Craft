"""The eight dances that pupils choose from in the quiz (`AVATAR_MOVES` in the
site's look.ts, in the same order), and sitting. Everybody shares them."""
import numpy as np

from act import both, flip, play
from kit import step
from motion import turn

AY = 0.128  # replaced below by the ankle of the ordinary body


def _setup():
    global AY, STAND
    from repertoire import AY as a, STAND as s

    AY, STAND = a, s


def dances(a, always):
    _setup()
    base = STAND | both(hand=(0.36, 1.02, 0.18), elbow=(0.8, -0.2, -0.6), palm=(-0.8, -0.2, 0), aim=(0, 0, 0), curl=0.7, thumb=0.6, spread=0, collar=(0, 0)) | {'eyes': 1, 'joy': 0, 'mouth': 1, 'glum': 0, 'brow': 0}
    happy = {'eyes': 0, 'joy': 1}

    def loop(keys, more=None):
        f = play([(t, p | always) for t, p in keys], True)
        L = keys[-1][0]

        def at(t):
            p = f(t % L if t < L else t)
            return a.pose(p | (more(t) if more else {}))

        return L, at

    air = lambda v=0.4: (lambda t: (0.3 * np.sin(t * 3.1), 0.1, -v))
    out = {}
    b = 0.46

    # Groove: a step to each side with the shoulders in it.
    left = base | happy | {
        'at': (0.085, 0.825, 0), 'hips': (8, 0, 7), 'spine': (-3, 2, -5), 'chest': (-10, 2, -5), 'head': (8, 0, 8), 'foot.l': (0.24, AY, 0.03), 'tilt.l': (14, 0, 0), 'foot.r': (-0.20, AY + 0.035, 0.0), 'tilt.r': (-14, 24, 0), 'toe.r': 24,
        'hand.l': (0.44, 1.22, 0.24), 'elbow.l': (0.9, -0.4, -0.3), 'palm.l': (-0.3, -0.7, 0.4), 'hand.r': (-0.32, 0.96, 0.14), 'elbow.r': (-0.9, 0, -0.5),
    }
    mid = base | {'at': (0, 0.790, 0), 'spine': (0, 5, 0), 'chest': (0, 5, 0), 'head': (0, -4, 0)}
    out['Dance0'] = (*loop([(0, mid), (b, left), (2 * b, mid), (3 * b, flip(left)), (4 * b, mid)]), air())

    # Spin: round on one foot, arms drawn in, and a stop with a flourish.
    wind = base | {'at': (0, 0.77, 0), 'hips': (-16, 5, 0), 'chest': (-18, 4, 0), 'head': (18, 0, 0), 'hand.l': (0.20, 1.10, 0.34), 'hand.r': (-0.50, 1.10, -0.06)}
    turned = base | {'at': (0, 0.905, 0), 'hand.l': (0.17, 1.17, 0.30), 'hand.r': (-0.17, 1.12, 0.32), 'elbow.l': (0.9, -0.3, 0), 'elbow.r': (-0.9, -0.3, 0), 'foot.l': (0.07, AY + 0.055, 0.02), 'tilt.l': (4, 34, 0), 'toe.l': 34, 'foot.r': (-0.12, AY + 0.26, 0.10), 'tilt.r': (-6, 16, 0), 'knee.r': (-0.4, 0, 1)}
    stop = base | happy | {'at': (0, 0.80, 0), 'hand.l': (0.52, 1.34, 0.12), 'hand.r': (-0.52, 1.34, 0.12), 'palm.l': (0, -0.2, 1), 'palm.r': (0, -0.2, 1), 'curl.l': 0.15, 'curl.r': 0.15, 'spread.l': 6, 'spread.r': 6, 'head': (0, -8, 0)} | both(foot=(0.24, AY, 0), tilt=(14, 0, 0))
    out['Dance1'] = (*loop([(0, base), (0.30, wind), (0.55, turned), (1.35, turned), (1.62, stop), (2.0, stop | {'at': (0, 0.835, 0)}), (2.4, base)], lambda t: {'whirl': 720 * float(step(t, 0.34, 1.62))}), lambda t: (0.6 * np.sin(t * 7), 0.2, -0.5))

    # Flip: a tucked somersault backwards.
    tuck = base | {'at': (0, 1.0, 0), 'hips': (0, -12, 0), 'spine': (0, 26, 0), 'chest': (0, 22, 0), 'head': (0, 16, 0)} | both(foot=(0.15, 0.66, 0.20), tilt=(4, 20, 0), knee=(0.25, 0.4, 1), hand=(0.24, 0.92, 0.36), elbow=(0.9, 0, -0.2))
    keys = [(0, base), (0.30, base | {'at': (0, 0.61, -0.04), 'hips': (0, 22, 0), 'spine': (0, 12, 0), 'chest': (0, 10, 0), 'head': (0, -28, 0)} | both(hand=(0.38, 0.96, -0.30), elbow=(0.6, 0.4, -0.7))),
            (0.38, both(hand=(0.60, 1.24, 0.06), elbow=(0.6, -0.3, -0.7), palm=(-0.4, 0, 0.8))),
            (0.46, base | {'at': (0, 0.89, 0), 'chest': (0, -8, 0), 'head': (0, -14, 0)} | both(hand=(0.36, 1.62, 0.14), elbow=(0.9, 0, 0.1), palm=(-0.6, 0, 0.6), foot=(0.18, AY + 0.06, 0), tilt=(6, 42, 0), toe=36)),
            (0.68, tuck), (0.88, tuck), (1.10, base | {'at': (0, 0.86, 0)} | both(foot=(0.21, AY + 0.03, 0.02), tilt=(8, 6, 0), hand=(0.50, 1.20, 0.12), palm=(0, -1, 0))),
            (1.24, base | {'at': (0, 0.62, -0.03), 'hips': (0, 18, 0), 'chest': (0, 12, 0), 'head': (0, -22, 0)} | both(hand=(0.48, 0.98, 0.20), foot=(0.23, AY, 0.02), tilt=(12, 0, 0))), (1.62, stop | {'at': (0, 0.85, 0)}), (2.0, stop), (2.4, base)]
    L, plain = loop(keys)
    middle = a.F.HIPS[1] * 1.15
    high = 0.80 * max(a.stride, 0.75)

    def over(t):
        G, hips, face = plain(t)
        k = np.clip((t - 0.46) / 0.68, 0, 1)
        if 0 < k < 1:
            R = turn(pitch=-360 * float(0.35 * k + 0.65 * step(k, 0.02, 0.98)))
            c = np.array([0, middle, 0])
            G, hips = {n: R @ g for n, g in G.items()}, c + R @ (np.asarray(hips) - c) + [0, high * 4 * k * (1 - k), 0]
        return G, hips, face

    out['Dance2'] = (L, over, lambda t: (0, 0.3, -0.6))

    # Shuffle: knees up in turn while the other foot slides.
    up = base | {
        'at': (0, 0.85, 0.02), 'hips': (6, 6, 0), 'spine': (-4, 5, 0), 'chest': (-12, 5, 0), 'head': (8, -8, 0), 'foot.l': (0.14, 0.40, 0.22), 'tilt.l': (4, 14, 0), 'knee.l': (0.2, 0.3, 1), 'foot.r': (-0.16, AY, -0.12), 'tilt.r': (-6, 6, 0),
        'hand.r': (-0.24, 1.20, 0.32), 'elbow.r': (-0.8, -0.5, -0.2), 'hand.l': (0.36, 0.98, -0.12), 'elbow.l': (0.5, 0, -1),
    }
    down = base | {'at': (0, 0.775, 0), 'hips': (0, 8, 0), 'spine': (0, 5, 0), 'chest': (0, 4, 0), 'head': (0, -9, 0), 'foot.l': (0.17, AY, 0.20), 'tilt.l': (6, 0, 0), 'foot.r': (-0.17, AY + 0.04, -0.24), 'tilt.r': (-6, 34, 0), 'toe.r': 32}
    s = 0.24
    out['Dance3'] = (*loop([(0, up), (s, down), (2 * s, flip(up)), (3 * s, flip(down)), (4 * s, up)]), air(1.0))

    # Star jump.
    together = base | {'at': (0, 0.775, 0), 'spine': (0, 5, 0), 'chest': (0, 5, 0), 'head': (0, -6, 0)} | both(foot=(0.13, AY, 0), tilt=(6, 0, 0), hand=(0.36, 0.90, 0.08), palm=(-1, 0, 0), curl=0.3)
    star = base | happy | {'at': (0, 1.12, 0), 'chest': (0, -5, 0), 'head': (0, -8, 0)} | both(foot=(0.42, 0.34, 0), tilt=(24, 24, 0), hand=(0.60, 1.58, 0.06), elbow=(0.6, 0.3, -0.5), palm=(0, 0, 1), aim=(0.6, 0.8, 0), curl=0.0, thumb=0.0, spread=9)
    apart = base | {'at': (0, 0.74, 0)} | both(foot=(0.33, AY, 0), tilt=(20, 0, 0), hand=(0.54, 1.30, 0.10), palm=(0, -0.6, 0.6), curl=0.2)
    out['Dance4'] = (*loop([(0, together), (0.28, star), (0.54, apart), (0.70, apart | {'at': (0, 0.77, 0)}), (0.92, together | {'at': (0, 0.90, 0)} | both(foot=(0.18, AY + 0.05, 0), tilt=(8, 14, 0))), (1.10, together)]), lambda t: (0, 1.0 * np.cos(t * 5.7), -0.4))

    # Headbang, with a guitar that is not there.
    rock = base | {'hips': (-10, 4, 0), 'foot.l': (0.28, AY, 0.10), 'tilt.l': (22, 0, 0), 'foot.r': (-0.28, AY, -0.08), 'tilt.r': (-22, 0, 0), 'hand.l': (0.50, 1.22, 0.24), 'elbow.l': (0.6, -0.8, -0.2), 'palm.l': (-0.3, 0.6, -0.3), 'curl.l': 0.6, 'elbow.r': (-0.9, 0, -0.5), 'palm.r': (0.6, 0, -0.8), 'curl.r': 0.6}
    fwd = rock | {'at': (0, 0.745, -0.01), 'spine': (0, 12, 0), 'chest': (0, 13, 0), 'head': (0, 24, 0), 'hand.r': (-0.12, 0.90, 0.34), 'eyes': 0, 'joy': 1}
    back = rock | {'at': (0, 0.795, 0.01), 'spine': (0, 0, 0), 'chest': (0, -6, 0), 'head': (0, -18, 0), 'hand.r': (-0.15, 1.06, 0.34), 'eyes': 0, 'joy': 1}
    out['Dance5'] = (*loop([(0, back), (0.26, fwd), (0.52, back | {'hips': (-6, 4, 0)}), (0.78, fwd | {'chest': (10, 13, 0), 'head': (8, 24, 4)}), (1.04, back)]), air(0.3))

    # Moonwalk: one foot slides back flat while the other is up on its toes.
    glide = base | {
        'at': (0, 0.815, -0.01), 'hips': (0, 7, 0), 'spine': (0, 5, 0), 'chest': (8, 3, 0), 'head': (-6, -12, 0), 'foot.l': (0.13, AY, -0.20), 'tilt.l': (4, 0, 0), 'toe.l': 0, 'foot.r': (-0.13, AY + 0.085, 0.10), 'tilt.r': (-4, 52, 0), 'toe.r': 52, 'knee.r': (-0.15, 0, 1),
        'hand.l': (0.32, 1.02, 0.20), 'elbow.l': (0.7, 0, -0.9), 'hand.r': (-0.36, 0.96, -0.10), 'elbow.r': (-0.6, 0, -1),
    }
    swap = glide | {'at': (0, 0.825, -0.01), 'foot.l': (0.13, AY + 0.075, -0.12), 'tilt.l': (4, 46, 0), 'toe.l': 46, 'foot.r': (-0.13, AY, 0.16), 'tilt.r': (-4, 0, 0), 'toe.r': 0}
    m = 0.36
    out['Dance6'] = (*loop([(0, flip(swap)), (m, glide), (m * 1.4, swap), (m * 2.4, flip(glide)), (m * 2.8, flip(swap))]), air(-0.8))

    # Power up: gathers it, shakes, and lets go.
    low = base | {'at': (0, 0.665, -0.02), 'hips': (0, 16, 0), 'spine': (0, 14, 0), 'chest': (0, 14, 0), 'head': (0, 4, 0), 'brow': -0.2} | both(foot=(0.29, AY, 0.02), tilt=(22, 0, 0), hand=(0.30, 0.96, 0.30), elbow=(1, 0, -0.3), palm=(-0.4, 0.8, 0), curl=1.0, thumb=1.0)
    burst = low | happy | {'at': (0, 0.835, 0.02), 'hips': (0, -5, 0), 'spine': (0, -7, 0), 'chest': (0, -10, 0), 'head': (0, -17, 0)} | both(hand=(0.60, 1.42, 0.02), elbow=(0.5, -0.7, -0.4), palm=(-0.3, 0.8, 0.4))
    shake = lambda t: 0.012 * np.sin(t * 52) * float(step(t, 0.35, 0.6) * (1 - step(t, 1.10, 1.22)))
    f7 = play([(t, p | always) for t, p in [(0, base), (0.45, low), (1.10, low | {'at': (0, 0.635, -0.02)}), (1.34, burst), (1.55, burst | {'at': (0, 0.86, 0.02)}), (2.15, burst), (2.7, base)]], True)

    def power(t):
        p = f7(t)
        p['at'] = np.asarray(p['at'], float) + [shake(t), 0, 0]
        return a.pose(p)

    out['Dance7'] = (2.7, power, lambda t: (0.4 * np.sin(t * 5), 3.2 * float(step(t, 1.12, 1.3) * (1 - step(t, 1.9, 2.3))), -0.4))

    # Sitting on something that flies, holding on.
    seat = base | {'at': (0, 0.52, 0), 'hips': (0, -4, 0), 'spine': (0, 4, 0), 'chest': (0, 2, 0), 'head': (0, -2, 0)} | both(foot=(0.33, AY + 0.03, 0.20), tilt=(14, 0, 0), knee=(0.6, 0.3, 1), hand=(0.17, 0.98, 0.36), elbow=(0.9, 0.0, -0.3), palm=(-0.4, -0.8, 0), curl=0.9, thumb=0.8)
    out['Sit'] = (*loop([(0, seat), (0.5, seat | {'at': (0, 0.535, 0), 'chest': (3, 4, 1), 'head': (5, -4, 0)}), (1.0, seat), (1.5, seat | {'at': (0, 0.535, 0), 'chest': (-3, 4, -1), 'head': (-5, -4, 0)}), (2.0, seat)]), lambda t: (0.4 * np.sin(t * 6), 0.2, -3.6))
    return out
