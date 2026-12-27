"""Prepares the pictures for build.py: sharper, with depth, and the body apart from its light.

  python3 prep.py <png folder> <work>

<work>/net holds three models, which run on this computer and are not part of
the site: up.onnx (made by upscaler.py), da2_s.onnx and human.onnx. See README.md.
"""
import glob, os, sys
import numpy as np
import onnxruntime as ort
from PIL import Image
from scipy import ndimage as nd

LIGHT = ('06', '16', '17', '18', '19', '20', '33')   # pictures with light effects
MEAN, SPREAD = [.485, .456, .406], [.229, .224, .225]
folder, work = sys.argv[1:]
for d in ('hi', 'dep'):
    os.makedirs(f'{work}/{d}', exist_ok=True)
upscale, depth, human = (ort.InferenceSession(f'{work}/net/{n}.onnx') for n in ('up', 'da2_s', 'human'))


def ask(net, picture, size):
    x = (np.asarray(picture.convert('RGB').resize((size, size), Image.BICUBIC)).astype(np.float32) / 255 - MEAN) / SPREAD
    return np.squeeze(net.run(None, {net.get_inputs()[0].name: x.astype(np.float32).transpose(2, 0, 1)[None]})[0])


for f in sorted(glob.glob(folder + '/*.png')):
    k = os.path.basename(f)[4:6]
    im = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32) / 255
    rgb, a = im[..., :3], im[..., 3]
    # Colours run on under the clear parts, so no fringe is sharpened into the edge.
    i = nd.distance_transform_edt(a < .08, return_distances=False, return_indices=True)
    y = upscale.run(None, {'x': rgb[i[0], i[1]].transpose(2, 0, 1)[None]})[0][0].transpose(1, 2, 0).clip(0, 1)
    y = np.asarray(Image.fromarray((y * 255).astype(np.uint8)).resize((640, 640), Image.BOX))
    edge = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((640, 640), Image.BICUBIC))
    big = Image.fromarray(np.dstack([y, edge]))
    big.save(f'{work}/hi/{k}.png')
    grey = Image.new('RGBA', big.size, (90, 90, 90, 255))
    grey.alpha_composite(big)
    np.save(f'{work}/dep/{k}.npy', ask(depth, grey, 518).astype(np.float32))
    if k in LIGHT:
        s = ask(human, grey, 320)
        s = (s - s.min()) / (s.max() - s.min())
        Image.fromarray((s * 255).astype(np.uint8)).resize((640, 640), Image.BICUBIC).save(f'{work}/dep/seg{k}.png')
    print(k, end=' ', flush=True)
