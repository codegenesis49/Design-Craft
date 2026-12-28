"""Makes the characters: python make.py ninja glitch capy

For each one, three copies of the same figure:
  dev/characters/models/<name>.glb  every detail, for the viewer
  public/avatars/<number>m.glb      for large pictures in the games
  public/avatars/<number>s.glb      for a whole class on one screen
"""
import sys
from importlib import import_module
from pathlib import Path

from sculpt import export

NUMBER = {'ninja': '03', 'glitch': '06', 'capy': '26'}
HOME = Path(__file__).resolve().parents[3]

if __name__ == '__main__':
    for name in sys.argv[1:] or NUMBER:
        c = import_module(name)
        for path, size, share in (
            (HOME / f'dev/characters/models/{name}.glb', 2048, 1),
            (HOME / f'public/avatars/{NUMBER[name]}m.glb', 1024, 0.6),
            (HOME / f'public/avatars/{NUMBER[name]}s.glb', 512, 0.22),
        ):
            export(str(path), c.parts(), c.SKELETON, size, c.EXTRA, share)
