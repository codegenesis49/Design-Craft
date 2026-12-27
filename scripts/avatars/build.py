"""Turns each flat picture into a figure that can move: see README.md.

  python3 build.py <work> <out> [ids]

<work> holds hi/NN.png (the picture at 640), dep/NN.npy (its depth) and, for
those with light effects, dep/segNN.png (which part is the body).
"""
import json, struct, sys, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from cast import CAST

N = 640
K = N / 560          # from the numbers in cast.py to picture dots
STEP = 10            # distance between points of the mesh
TALL = 2.9 / 584     # dots to the units of the games


def area(shape, fill=True):
    im = Image.new('L', (N, N))
    d = ImageDraw.Draw(im)
    if len(shape) == 4 and not isinstance(shape[0], tuple):
        x, y, rx, ry = (v * K for v in shape)
        d.ellipse((x - rx, y - ry, x + rx, y + ry), fill=255)
    else:
        d.polygon([(x * K, y * K) for x, y in shape], fill=255)
    return np.asarray(im) > 0


def spread(rgb, hole, good, rough=1.0):
    """Paints `hole` from the nearest `good` dots, with their grain."""
    out = rgb.copy()
    ys, xs = np.nonzero(good)
    if not len(ys):
        return out
    soft, weight = np.zeros_like(rgb), np.zeros(hole.shape)
    todo = np.where(good[..., None], rgb, 0)
    for s in (4, 9, 20, 45):
        k = 1 / s ** 2.2
        g = nd.gaussian_filter(good.astype(float), s)
        soft += k * np.dstack([nd.gaussian_filter(todo[..., c], s) for c in range(3)])
        weight += k * g
    soft /= np.maximum(weight, 1e-9)[..., None]
    # Strands: fine detail borrowed from the nearest painted part.
    detail = (rgb - np.dstack([nd.gaussian_filter(rgb[..., c], 5) for c in range(3)])) * good[..., None]
    cy, cx = ys.mean(), xs.mean()
    yy, xx = np.nonzero(hole)
    idx = nd.distance_transform_edt(~good, return_distances=False, return_indices=True)
    ey, ex = idx[0][yy, xx], idx[1][yy, xx]
    my, mx = np.clip(2 * ey - yy, 0, N - 1), np.clip(2 * ex - xx, 0, N - 1)
    ok = good[my, mx]
    # Mostly the usual colour, so a bright collar does not run into the hair.
    usual = np.median(rgb[good], 0)
    fill = soft[yy, xx] * .3 + usual * .7 + rough * 0.8 * detail[my, mx] * ok[:, None]
    out[yy, xx] = fill
    # No seam where the paint meets the picture.
    edge = nd.gaussian_filter(hole.astype(float), 3)[..., None]
    blurred = np.dstack([nd.gaussian_filter(out[..., c], 1.6) for c in range(3)])
    band = (np.abs(edge - 0.5) < 0.42)
    return np.where(band, blurred, out).clip(0, 1)


def across(rgb, hole, good):
    """Paints `hole` row by row from the cloth to its left and right."""
    out = rgb.copy()
    rows = np.nonzero(hole.any(1))[0]
    ends = np.full((len(rows), 2, 3), np.nan)
    edges = np.zeros((len(rows), 2))
    for i, y in enumerate(rows):
        xs = np.nonzero(hole[y])[0]
        edges[i] = xs[0], xs[-1]
        for s, part in enumerate((slice(max(0, xs[0] - 34), max(1, xs[0] - 3)), slice(xs[-1] + 4, xs[-1] + 35))):
            ok = good[y, part]
            if ok.sum() > 4:
                ends[i, s] = np.median(rgb[y, part][ok], 0)
    for s in (0, 1):
        ok = ~np.isnan(ends[:, s, 0])
        if ok.any():
            for ch in range(3):
                ends[:, s, ch] = np.interp(np.arange(len(rows)), np.nonzero(ok)[0], ends[ok, s, ch])
    for s in (0, 1):
        if np.isnan(ends[0, s, 0]): ends[:, s] = ends[:, 1 - s]
    if np.isnan(ends).any():
        return out
    ends = nd.gaussian_filter1d(nd.median_filter(ends, (25, 1, 1)), 7, axis=0)
    for i, y in enumerate(rows):
        xs = np.nonzero(hole[y])[0]
        k = ((xs - edges[i, 0]) / max(1, edges[i, 1] - edges[i, 0]))[:, None]
        # A soft fold down the middle keeps it from looking flat.
        out[y, xs] = (ends[i, 0] * (1 - k) + ends[i, 1] * k) * (1 - .1 * np.exp(-((k - .5) / .07) ** 2))
    band = nd.binary_dilation(hole, iterations=5) & ~nd.binary_erosion(hole, iterations=5)
    blurred = np.dstack([nd.gaussian_filter(out[..., c], 2.4) for c in range(3)])
    return np.where((band & hole)[..., None], blurred, out).clip(0, 1)


def skeleton(c):
    """[name, parent, joint, end, radius] for each bone, in picture dots."""
    P = lambda p: (p[0] * K, p[1] * K)
    hip, neck = P(c['hip']), P(c['neck'])
    mid = ((hip[0] + neck[0]) / 2, (hip[1] + neck[1]) / 2)
    head = P(c['head'][:2])
    b = [['hips', -1, hip, hip, 46], ['spine', 0, mid, mid, 50], ['chest', 1, (mid[0] * .5 + neck[0] * .5, mid[1] * .5 + neck[1] * .5), neck, 42],
         ['head', 2, neck, head, c['head'][2] * K * .8]]
    wide = abs(c['ra'][0][0] - c['la'][0][0]) * K / 2
    b[1][4] = b[2][4] = max(36, wide * .8)
    for s in 'lr':
        up, elbow, hand = map(P, c[s + 'a'])
        thin = 17 if s in c.get('free', '') else 22
        b.append([s + 'arm', 2, up, elbow, thin])
        b.append([s + 'fore', len(b) - 1, elbow, hand, thin])
        b.append([s + 'hand', len(b) - 1, hand, (hand[0] + (hand[0] - elbow[0]) * .35, hand[1] + (hand[1] - elbow[1]) * .35), 20])
    for s in 'lr':
        top, knee, foot = map(P, c[s + 'l'])
        b.append([s + 'thigh', 0, top, knee, 32])
        b.append([s + 'shin', len(b) - 1, knee, foot, 28])
        toe = (foot[0] + (10 if s == 'r' else -4) * K, foot[1] + 18 * K)
        b.append([s + 'foot', len(b) - 1, foot, toe, 34])
    names = [x[0] for x in b]
    for kind, to in (('hair', 'head'), ('coat', 'hips'), ('wings', 'chest')):
        for n, chain in enumerate(c.get(kind, [])):
            parent = names.index(to) if not (kind == 'hair' and c['name'] == 'Purple ninja') else names.index('chest')
            pts = list(map(P, chain))
            pts.append((pts[-1][0] * 2 - pts[-2][0], pts[-1][1] * 2 - pts[-2][1]))
            for j in range(len(pts) - 1):
                b.append([f'{kind}{n}{j}', parent, pts[j], pts[j + 1] if j < len(pts) - 2 else ((pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2), 26])
                parent = len(b) - 1
    if 'prop' in c:
        p = c['prop']
        x0, y0, x1, y1 = p['box']
        b.append(['prop', names.index(p['to'][0] + 'hand'), P(p['at']), P(((x0 + x1) / 2, (y0 + y1) / 2)), 40])
    if 'ball' in c:
        x, y, r = c['ball']
        b.append(['ball', -1 if c['fx'] == 'fire' else names.index('lhand'), P((x, y)), P((x, y)), r * K])
    return b


def weights(c, bones, mask, pts):
    """How far each point follows each bone, measured through the body."""
    G = 4
    small = mask[G // 2::G, G // 2::G]
    n = small.shape[0]
    ids = -np.ones(small.shape, int)
    ys, xs = np.nonzero(small)
    ids[ys, xs] = np.arange(len(ys))
    rows, cols, cost = [], [], []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        yy, xx = ys + dy, xs + dx
        ok = (yy < n) & (xx < n) & (xx >= 0)
        j = np.full(len(ys), -1)
        j[ok] = ids[yy[ok], xx[ok]]
        ok = j >= 0
        rows += [np.arange(len(ys))[ok]]; cols += [j[ok]]; cost += [np.full(ok.sum(), np.hypot(dx, dy) * G)]
    g = coo_matrix((np.concatenate(cost), (np.concatenate(rows), np.concatenate(cols))), (len(ys),) * 2).tocsr()
    cx, cy = xs * G + G / 2, ys * G + G / 2
    W = np.zeros((len(pts), len(bones)))
    near = nd.distance_transform_edt(~small, return_distances=False, return_indices=True)
    py = np.clip((pts[:, 1] / G).astype(int), 0, n - 1); px = np.clip((pts[:, 0] / G).astype(int), 0, n - 1)
    where = ids[near[0][py, px], near[1][py, px]]
    for k, (name, _, a, e, r) in enumerate(bones):
        ax, ay = a; ux, uy = e[0] - ax, e[1] - ay
        L = ux * ux + uy * uy
        t = np.clip(((cx - ax) * ux + (cy - ay) * uy) / L, 0, 1) if L > 1 else 0
        d = np.hypot(cx - ax - t * ux, cy - ay - t * uy)
        core = d < max(6, r * .3)
        if not core.any():
            core = d <= d.min() + 1
        far = dijkstra(g, directed=False, indices=np.nonzero(core)[0], min_only=True)
        far = np.where(np.isfinite(far), far, 9999)
        # Straight distance counts too, so weights stay smooth.
        W[:, k] = 1 / (far[where] / r + .12) ** 5
        if name == 'head' and not c.get('solid'):
            top = pts[:, 1] < bones[3][2][1] - 6
            W[top, k] *= 6
        if name == 'prop':
            x0, y0, x1, y1 = (v * K for v in c['prop']['box'])
            inside = (pts[:, 0] > x0) & (pts[:, 0] < x1) & (pts[:, 1] > y0) & (pts[:, 1] < y1) & (pts[:, 0] < bones[[q[0] for q in bones].index('lthigh')][2][0] - 8)
            W[inside] = 0; W[inside, k] = 1; W[~inside, k] = 0
        if name == 'ball':
            inside = np.hypot(pts[:, 0] - a[0], pts[:, 1] - a[1]) < r * 1.06
            W[inside] = 0; W[inside, k] = 1; W[~inside, k] = 0
    if c.get('solid'):
        # A box does not bend: everything but the limbs belongs to the hips.
        soft = [k for k, q in enumerate(bones) if q[0] in ('spine', 'chest', 'head')]
        W[:, 0] += W[:, soft].sum(1); W[:, soft] = 0
        box = area([(75, 95), (230, 0), (300, 25), (360, 325), (150, 395), (30, 340), (15, 250)]) if c['style'] == 'stand' else area([(80, 60), (285, 15), (362, 325), (150, 370)])
        inside = box[np.clip(pts[:, 1].astype(int), 0, N - 1), np.clip(pts[:, 0].astype(int), 0, N - 1)]
        W[inside] = 0; W[inside, 0] = 1
    order = np.argsort(-W, 1)[:, :4]
    top = np.take_along_axis(W, order, 1)
    top /= top.sum(1, keepdims=True)
    # Even out jumps between neighbours.
    return order, top


def build(k, work, out):
    c = CAST[k]
    im = np.asarray(Image.open(f'{work}/hi/{k}.png')).astype(float) / 255
    rgb, alpha = im[..., :3], im[..., 3]
    body = alpha.copy()
    fx = c.get('fx')
    if fx:
        seg = np.asarray(Image.open(f'{work}/dep/seg{k}.png').convert('L')) / 255
        seg = np.clip((seg - .35) / .3, 0, 1)
        if 'ball' in c:
            x, y, r = c['ball']
            seg = np.maximum(seg, np.clip(1.5 - np.hypot(np.mgrid[:N, :N][1] - x * K, np.mgrid[:N, :N][0] - y * K) / (r * K) * 1.0, 0, 1) > .5)
        body = alpha * seg
        lab, n = nd.label(body > .4)
        if n > 1:
            sizes = nd.sum(body > .4, lab, range(1, n + 1))
            for j, s in enumerate(sizes):
                if s < 500: body[lab == j + 1] = 0
    mask = body > .4
    d = np.load(f'{work}/dep/{k}.npy')
    d = np.asarray(Image.fromarray(d).resize((N, N), Image.BICUBIC))
    lo, hi = np.percentile(d[mask], (3, 97))
    d = np.clip((d - lo) / (hi - lo), -.3, 1.3)
    edge = nd.distance_transform_edt(mask)
    R = 52
    e = np.clip(edge / R, 0, 1)
    puff = np.sqrt(1 - (1 - e) ** 2)
    rim = np.clip(edge / 22, 0, 1)
    smooth = nd.gaussian_filter(np.where(mask, d, 0), 5) / np.maximum(nd.gaussian_filter(mask.astype(float), 5), .05)
    zf = 50 * puff + 46 * (smooth - .5) * rim
    zb = -44 * puff
    zf = np.maximum(zf, zb + 2) * (edge > 0)
    # Past the edge both sheets carry on to the other side, so between two points
    # of the mesh they cross right at the outline and leave no slit.
    out_, near_ = nd.distance_transform_edt(~mask, return_indices=True)
    here = np.mgrid[:N, :N]
    back_y, back_x = (np.clip(2 * near_[q] - here[q], 0, N - 1) for q in (0, 1))
    past = (out_ > 0) & (out_ < 16)
    zf, zb = (np.where(past, -v[back_y, back_x], v) for v in (zf, zb * (edge > 0)))

    for x, y, rx, ry, sx, sy in c.get('rim', []):
        # A white rim light that would stretch when the hair swings away from the sleeve.
        sample = np.median(rgb[int(sy * K) - 4:int(sy * K) + 5, int(sx * K) - 4:int(sx * K) + 5].reshape(-1, 3), 0)
        white = nd.binary_dilation(area((x, y, rx, ry)) & (rgb.min(2) > .6), iterations=3)
        soft = nd.gaussian_filter(white.astype(float), 1.5)[..., None]
        rgb = rgb * (1 - soft) + sample * .9 * soft

    # ---- Points: a grid over the body, one step past its edge
    grow = nd.binary_dilation(mask, iterations=5)
    g = np.arange(0, N + 1, STEP)
    cell = np.add.reduceat(np.add.reduceat(grow, g[:-1], 0), g[:-1], 1) > 0
    index = -np.ones((len(g), len(g)), int)
    used = np.zeros_like(index, bool)
    for dy in (0, 1):
        for dx in (0, 1):
            used[dy:dy + cell.shape[0], dx:dx + cell.shape[1]] |= cell
    index[used] = np.arange(used.sum())
    gy, gx = np.nonzero(used)
    pts = np.stack([gx * STEP, gy * STEP], 1).astype(float)
    at = lambda a: nd.map_coordinates(nd.gaussian_filter(a, 1.5), [pts[:, 1].clip(0, N - 1), pts[:, 0].clip(0, N - 1)], order=1)
    tris = []
    for y, x in zip(*np.nonzero(cell)):
        a, b, cc, dd = index[y, x], index[y, x + 1], index[y + 1, x], index[y + 1, x + 1]
        tris += [(a, cc, b), (b, cc, dd)] if (x + y) % 2 else [(a, cc, dd), (a, dd, b)]
    bones = skeleton(c)
    order, w = weights(c, bones, mask, pts)

    ground = np.nonzero(mask.any(1))[0].max()
    xs = np.nonzero(mask[int(ground) - 60:].any(0))[0]
    centre = (xs.min() + xs.max()) / 2 if c.get('style') not in ('stand', 'hop') else c['hip'][0] * K
    head = dict(name=c['name'], n=len(pts), t=len(tris), centre=float(centre), ground=float(ground), unit=TALL,
                bones=[dict(n=n_, p=p, x=round(a[0], 1), y=round(a[1], 1)) for n_, p, a, _, _ in bones],
                free=c.get('free', ''), bent=c.get('bent', ''), style=c.get('style', 'run'), wing=bool(c.get('wing')), fx=fx or '',
                eyes=[[round(v * K, 1) for v in q] for q in c['eyes']], glow=[[round(v * K, 1) for v in q] for q in c.get('glow', [])], skin=[],
                top=float(np.nonzero(mask.any(1))[0].min()))
    for x, y, rx, ry in head['eyes']:
        # The lid takes the colour of the cheek just below the eye.
        patch = rgb[int(y + ry * 1.25):int(y + ry * 1.25) + 8, int(x - rx * .5):int(x + rx * .5)].reshape(-1, 3)
        head['skin'].append([round(float(v), 3) for v in np.median(patch, 0)])
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    tri = np.array(tris, np.uint16)
    data = np.column_stack([pts, at(zf) * 8, at(zb) * 8]).round().astype(np.int16)
    raw = struct.pack('<I', len(text)) + text + data.tobytes() + order.astype(np.uint8).tobytes() + (w * 255).round().astype(np.uint8).tobytes() + tri.tobytes()
    open(f'{out}/{k}.bin', 'wb').write(raw)

    # ---- Pictures: front, back and light
    back = rgb.copy()
    neck = c['neck'][1] * K
    yy = np.mgrid[:N, :N][0]
    inside = edge > 9
    skin = lambda x: (x[..., 0] > .42) & (x[..., 0] > x[..., 2] * 1.4) & (x[..., 1] > .2) & (x[..., 1] < x[..., 0] * .86) & (x[..., 1] > x[..., 2] * .95)
    shapes = ([c['chest']] if c.get('chest') else []) + c.get('back', [])
    if not c.get('face') and not c.get('back'):
        # Animals seen from behind: paint over the eye.
        shapes += [(x, y, rx * 1.7, ry * 2.2) for x, y, rx, ry in c['eyes']]
    for shape_ in shapes:
        hole = area(shape_) & mask
        good = mask & inside & ~hole
        if k not in ('23', '24', '25', '29', '30', '26'): good &= ~skin(back)
        if 'cloth' in c and not (k == '30' and shape_[0] == 238):
            x, y = (int(v * K) for v in c['cloth'])
            good &= np.abs(rgb - np.median(rgb[y - 4:y + 5, x - 4:x + 5].reshape(-1, 3), 0)).max(2) < .24
        back = across(back, hole, good)
    if c.get('face'):
        hole = area(c['face']) & mask
        x, y, r = c['head']
        if k not in ('20', '34'):
            hole |= nd.binary_dilation(skin(back) & area((x, y, r * 1.15, r * 1.15)) & (yy < neck + 12), iterations=5) & mask
        good = area((x, y, r * 1.1, r * 1.1)) & mask & inside & ~nd.binary_dilation(hole, iterations=3) & (yy < neck - 14)
        if k in ('20', '34'): good &= yy < y * K
        back = spread(back, hole, good, .6)
    # A little darker, as the light is in front.
    back = back * .93
    def save(name, colour, a, q):
        i = nd.distance_transform_edt(a < .02, return_distances=False, return_indices=True)
        full = colour[i[0], i[1]]
        if a is body:
            # The outline curves round the side, where its bright rim would
            # smear, so it takes the colour just inside it.
            far, i = nd.distance_transform_edt(edge < 5, return_indices=True)
            full = np.where(((far > 0) & (far < 11))[..., None], full[i[0], i[1]] * .8 + full * .2, full)
        Image.fromarray((np.dstack([full, a]).clip(0, 1) * 255).round().astype(np.uint8)).save(f'{out}/{name}.webp', quality=q, method=6, alpha_quality=90, exact=True)
    save(k, rgb, body, 88)
    save(k + 'b', back, body, 70)
    if fx:
        rest = alpha * (1 - np.clip(nd.gaussian_filter(nd.grey_dilation(body, 5), 1.5) * 1.1, 0, 1))
        # The light goes on behind the body, so no hole shows when it moves.
        pre = np.dstack([rgb * rest[..., None], rest])
        far = np.dstack([nd.gaussian_filter(pre[..., j], 14) + .05 * nd.gaussian_filter(pre[..., j], 60) for j in range(4)])
        w_ = (nd.gaussian_filter((~mask).astype(float), 14) + .05 * nd.gaussian_filter((~mask).astype(float), 60))[..., None] + .002
        far /= w_
        m = nd.gaussian_filter(nd.grey_dilation(body, 5), 1.5)[..., None]
        if fx == 'shield':
            # The honeycomb goes on behind the body: patched with itself, turned
            # round its middle to a part that shows.
            m = nd.gaussian_filter(nd.grey_dilation(body, 17), 3)
            wide_, high = (np.nonzero((rest > .25).sum(q) > 3)[0] for q in (0, 1))
            r = (wide_.max() - wide_.min()) / 2
            cx, cy = (wide_.max() + wide_.min()) / 2, high.min() + r
            gy, gx = np.mgrid[:N, :N] - np.array([cy, cx])[:, None, None]
            patch, need = np.zeros_like(pre), np.ones((N, N))
            for turn in (180, 60, 300, 120, 240, 30, 90, 150, 210, 270, 330):
                q = np.radians(turn)
                at_ = [gy * np.cos(q) + gx * np.sin(q) + cy, gx * np.cos(q) - gy * np.sin(q) + cx]
                free = np.clip(1 - 2 * nd.map_coordinates(m, at_, order=1, cval=1), 0, 1) * need
                patch += np.dstack([nd.map_coordinates(pre[..., j], at_, order=1) for j in range(4)]) * free[..., None]
                need = need - free
            m = m[..., None]
            pre = pre * (1 - m) + patch * m * (np.hypot(gx, gy) < r)[..., None]
            far = far * 0
        pre = pre + far * m * (.9 if fx in ('shield', 'fire', 'burst') else .25)
        a = pre[..., 3].clip(0, 1)
        save(k + 'f', (pre[..., :3] / np.maximum(a, .02)[..., None]).clip(0, 1), a, 80)
    # A still portrait for the picker and for browsers without 3D: the original.
    return len(pts), len(raw)


if __name__ == '__main__':
    _, work, out, *only = sys.argv
    os.makedirs(out, exist_ok=True)
    from multiprocessing import Pool
    ids = only or list(CAST)
    with Pool(4) as p:
        for k, r in zip(ids, p.starmap(build, [(k, work, out) for k in ids])):
            print(k, *r, end=' | ')
