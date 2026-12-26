import os, sys
from hero import *
B = Base(sys.argv[1]); R = rocketbox(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skeleton.bin'))
def man(race='caucasian', muscle=1., heavy=0., v=.8, **x):
    m = {f'macrodetails/{race}-male-young': 1, 'macrodetails/universal-male-young-maxmuscle-averageweight': muscle*(1-heavy), 'macrodetails/universal-male-young-maxmuscle-maxweight': muscle*heavy,
         'macrodetails/universal-male-young-averagemuscle-averageweight': 1-muscle, 'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions': 1, 'torso/torso-vshape-incr': v,
         'torso/torso-muscle-pectoral-incr': .5, 'torso/torso-muscle-dorsi-incr': .5, 'chin/chin-width-incr': .4}
    for S in 'lr': m.update({f'armslegs/{S}-upperarm-shoulder-muscle-incr': .7, f'armslegs/{S}-upperarm-muscle-incr': .5, f'armslegs/{S}-lowerarm-muscle-incr': .6, f'armslegs/{S}-hand-scale-incr': .25})
    m.update(x); return m
def woman(race='caucasian', muscle=.7, v=.4, **x):
    m = {f'macrodetails/{race}-female-young': 1, 'macrodetails/universal-female-young-maxmuscle-averageweight': muscle, 'macrodetails/universal-female-young-averagemuscle-averageweight': 1-muscle,
         'macrodetails/proportions/female-young-maxmuscle-averageweight-idealproportions': 1, 'torso/torso-vshape-incr': v}
    for S in 'lr': m.update({f'armslegs/{S}-upperarm-shoulder-muscle-incr': .3, f'armslegs/{S}-hand-scale-incr': .15})
    m.update(x); return m
