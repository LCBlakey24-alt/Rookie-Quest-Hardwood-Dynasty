"""Builds the people in the 3D hall: the basketball player in public/models/athlete.*, what turns that figure into a referee in
official.*, and the spectators in crowd.*.

Everything it reads was released by the MakeHuman project under CC0 1.0, so the result may be sold without credit:
  https://github.com/makehumancommunity/makehuman               (body, shapes, joints and weights: makehuman/data)
  https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip
The players' skin is that pack's muscled body, proxymeshes/male_muscle_13290. Only the shape of the trainers is used. Their
photograph shows a real maker's badge, so it is never read: the design painted here is the game's own, and so is the kit, which
is cut here from flat panels and hung on each body until it settles.

  python scripts/build_athlete.py MAKEHUMAN_DATA_DIR UNPACKED_ASSET_PACK_DIR [OUTPUT_DIR]
Needs numpy, scipy, Pillow and fast-simplification. The same input always gives the same output.
"""
import json
import multiprocessing
import sys
from pathlib import Path
import fast_simplification
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation, Slerp

DATA, PACK = Path(sys.argv[1]), Path(sys.argv[2])
OUT = Path(sys.argv[3] if len(sys.argv) > 3 else Path(__file__).resolve().parent.parent / 'public/models')
SIZE, TALL = 1024, 2.0

BONES = ['hips', 'spine', 'chest', 'neck', 'head'] + [name + end for end in 'LR' for name in
    ('clavicle', 'deltoid', 'shoulder', 'elbow', 'wrist', 'fingers', 'tips', 'thigh', 'knee', 'ankle', 'toe')]


def read_obj(path):
    points, uvs, groups, group = [], [], {}, ''
    for line in open(path):
        word = line.split()
        if not word: continue
        if word[0] == 'v': points.append([float(n) for n in word[1:4]])
        elif word[0] == 'vt': uvs.append([float(n) for n in word[1:3]])
        elif word[0] == 'g': group = word[1]
        elif word[0] == 'f': groups.setdefault(group, []).append([tuple(int(n) - 1 for n in corner.split('/')[:2]) for corner in word[1:]])
    return np.array(points), np.array(uvs), groups


BASE, BASE_UV, GROUPS = read_obj(DATA / '3dobjs/base.obj')
RIG = json.load(open(DATA / 'rigs/default.mhskel'))
WEIGHTS = json.load(open(DATA / 'rigs/default_weights.mhw'))['weights']


def target(name):
    move = np.zeros_like(BASE)
    for line in open(DATA / 'targets' / (name + '.target')):
        if line[0] != '#' and line.strip():
            i, *xyz = line.split()
            move[int(i)] = [float(n) for n in xyz]
    return move


def shape(muscle=.75, weight=.5, tall=.35, ideal=.35, people=(1, 0, 0), sex='male', **extra):
    """A young adult: muscle and weight from 0 to 1, and a blend of the three face families."""
    young, points = f'macrodetails/universal-{sex}-young-', BASE.copy()
    sides = [('minmuscle', max(0, 1 - muscle * 2)), ('averagemuscle', 1 - abs(muscle * 2 - 1)), ('maxmuscle', max(0, muscle * 2 - 1))]
    loads = [('minweight', max(0, 1 - weight * 2)), ('averageweight', 1 - abs(weight * 2 - 1)), ('maxweight', max(0, weight * 2 - 1))]
    for m, a in sides:
        for w, b in loads:
            if a * b:
                points += a * b * (target(f'{young}{m}-{w}') + tall * target(f'macrodetails/height/{sex}-young-{m}-{w}-maxheight')
                    + ideal * target(f'macrodetails/proportions/{sex}-young-{m}-{w}-idealproportions'))
    for name, amount in zip(('african', 'caucasian', 'asian'), people):
        if amount: points += amount * target(f'macrodetails/{name}-{sex}-young')
    # The library's tall figures get their height below the knee. Move some of it to the thigh.
    points += .55 * target('measure/measure-lowerleg-height-decr') + .5 * target('measure/measure-upperleg-height-incr')
    for name, amount in extra.items(): points += amount * target(name.replace('__', '/').replace('_', '-'))
    return points


body = np.unique([corner[0] for face in GROUPS['body'] for corner in face])
standard = shape()
low, high = standard[body, 1].min(), standard[body, 1].max()
scale = TALL / (high - low)
settle = lambda points: (points - [0, points[body, 1].min(), 0]) * scale


def joint(points, bone, end='head'): return points[RIG['joints'][f'{bone}____{end}']].mean(0)


def joints(points):
    at = lambda *names: np.mean([joint(points, name) for name in names], 0)
    found = {'hips': at('upperleg01.L', 'upperleg01.R', 'upperleg02.L', 'upperleg02.R'), 'spine': at('spine04'), 'chest': at('spine02'), 'neck': at('neck01'), 'head': at('head')}
    for end in 'LR':
        found.update({name + end: at(*[one + '.' + end for one in source]) for name, source in dict(
            clavicle=['clavicle'], deltoid=['upperarm01'], shoulder=['upperarm01'], elbow=['lowerarm01'], wrist=['wrist'], fingers=['finger2-1', 'finger3-1', 'finger4-1', 'finger5-1'],
            tips=['finger2-2', 'finger3-2', 'finger4-2', 'finger5-2'], thigh=['upperleg01', 'upperleg02'], knee=['lowerleg01'], ankle=['foot'], toe=['toe2-1', 'toe3-1']).items()})
        found['end' + end] = np.mean([joint(points, f'finger{n}-3.{end}', 'tail') for n in (2, 3, 4)], 0)
    return found


def owner(name):
    """Which of this game's bones carries each of the library's, as [bone, share] pairs."""
    stem, _, end = name.partition('.')
    if stem in ('root', 'pelvis', 'spine05'): return [('hips', 1)]
    if stem == 'spine04': return [('hips', .5), ('spine', .5)]
    if stem == 'spine03': return [('spine', 1)]
    if stem == 'spine02': return [('spine', .4), ('chest', .6)]
    if stem in ('spine01', 'breast'): return [('chest', 1)]
    if stem in ('neck01', 'neck02'): return [('neck', 1)]
    if stem == 'neck03': return [('neck', .5), ('head', .5)]
    if stem == 'clavicle': return [('clavicle' + end, 1)]
    if stem == 'shoulder01': return [('clavicle' + end, .55), ('shoulder' + end, .45)]
    for start, bone in (('upperarm', 'shoulder'), ('lowerarm', 'elbow'), ('wrist', 'wrist'), ('metacarpal', 'wrist'), ('finger1', 'wrist'), ('upperleg', 'thigh'), ('lowerleg', 'knee'), ('foot', 'ankle'), ('toe', 'toe')):
        if stem.startswith(start): return [(bone + end, 1)]
    if stem.startswith('finger'): return [(('fingers' if stem.endswith('-1') else 'tips') + end, 1)]
    return [('head', 1)]


skin_weight = np.zeros((len(BASE), len(BONES)))
for name, rows in WEIGHTS.items():
    for bone, share in owner(name):
        for i, amount in rows: skin_weight[int(i), BONES.index(bone)] += amount * share
skin_weight[skin_weight.sum(1) == 0, BONES.index('head')] = 1
skin_weight /= skin_weight.sum(1, keepdims=True)


def ease_shoulders(rounds=14, reach=.15):
    """The library's arms hang less far than a player's. Share the bend over more of the shoulder, or its skin folds over itself."""
    global skin_weight
    pairs = np.unique(np.sort([(a[0], b[0]) for face in GROUPS['body'] for a, b in zip(face, face[1:] + face[:1])], axis=1), axis=0)
    both = np.vstack([pairs, pairs[:, ::-1]])
    count = np.maximum(1, np.bincount(both[:, 0], minlength=len(BASE)))[:, None]
    near = np.zeros(len(BASE))
    for end in 'LR':
        spot = joint(standard, 'upperarm01.' + end)
        near = np.maximum(near, np.clip(1.6 * (1 - np.linalg.norm(standard - spot, axis=1) * scale / reach), 0, 1))
    for _ in range(rounds):
        around = np.zeros_like(skin_weight)
        np.add.at(around, both[:, 0], skin_weight[both[:, 1]])
        skin_weight += near[:, None] * .6 * (around / count - skin_weight)


ease_shoulders()
for end in 'LR':
    # The deltoid takes half of the arm's turn, so the skin bends round the shoulder in two easy steps.
    still, middle, arm = (BONES.index(name + end) for name in ('clavicle', 'deltoid', 'shoulder'))
    both = skin_weight[:, still] + skin_weight[:, arm]
    t = skin_weight[:, arm] / np.maximum(both, 1e-9)
    skin_weight[:, middle] = both * (1 - np.abs(2 * t - 1))
    skin_weight[:, still], skin_weight[:, arm] = both * np.clip(1 - 2 * t, 0, 1), both * np.clip(2 * t - 1, 0, 1)


class Fitted:
    """Something laid over the library's figure: each of its points hangs from three points of the body."""
    def __init__(self, folder, name, kind='mhclo'):
        self.points, self.uv, groups = read_obj(folder / f'{name}.obj')
        self.faces = [face for group in groups.values() for face in group]
        self.rows, self.hide, self.size, section = [], set(), {}, ''
        for line in open(folder / f'{name}.{kind}'):
            word = line.split()
            if not word or word[0].startswith('#'): continue
            if word[0] in ('x_scale', 'y_scale', 'z_scale'): self.size[word[0][0]] = (int(word[1]), int(word[2]), float(word[3]))
            elif word[0] in ('verts', 'delete_verts'): section = word[0]
            elif section == 'verts' and word[0].lstrip('-').isdigit():
                self.rows.append((int(word[0]),) * 3 + (1, 0, 0, 0, 0, 0) if len(word) == 1 else tuple(int(n) for n in word[:3]) + tuple(float(n) for n in word[3:9]))
            elif section == 'delete_verts':
                text = line.replace(' - ', '-').split()
                for part in text:
                    a, _, b = part.partition('-')
                    self.hide.update(range(int(a), int(b or a) + 1))
        rows = np.array(self.rows)
        self.on, self.share, self.off = rows[:, :3].astype(int), rows[:, 3:6], rows[:, 6:9]

    def fit(self, points, raised=1):
        size = [abs(points[a, i] - points[b, i]) / length for i, (a, b, length) in enumerate(self.size[axis] for axis in 'xyz')]
        return np.einsum('ij,ijk->ik', self.share, points[self.on]) + self.off * size * raised

    def weight(self): return np.einsum('ij,ijk->ik', np.clip(self.share, 0, None) / np.clip(self.share, 0, None).sum(1, keepdims=True), skin_weight[self.on])


# The library's figure for muscled bodies: its triangles follow the collarbones, the shoulder caps and the muscles of the arms.
flesh = Fitted(PACK / 'proxymeshes/male_muscle_13290', 'male_muscle_13290', 'proxy')
shoes, eyes = Fitted(PACK / 'clothes/shoes06', 'shoes06'), Fitted(PACK / 'eyes/low-poly', 'low-poly')
# The corners of what a player's body can be, from average to full muscle and from no spare weight to plenty. The game mixes
# them until the body weighs what the player weighs.
people = {
    'base': dict(), 'power': dict(muscle=1, weight=.5), 'thin': dict(muscle=.5, weight=0), 'soft': dict(muscle=.5, weight=1), 'cut': dict(muscle=1, weight=0), 'mass': dict(muscle=1, weight=1),
    'face1': dict(people=(0, 1, 0)), 'face2': dict(people=(0, 0, 1)),
    'face3': dict(people=(.8, .2, 0), chin__chin_width_incr=.7, head__head_square=.5, nose__nose_scale_horiz_incr=.4),
    'face4': dict(people=(.7, .1, .2), head__head_oval=.6, chin__chin_height_incr=.5, nose__nose_scale_vert_incr=.5),
    'face5': dict(people=(.5, .5, 0), head__head_rectangular=.5, nose__nose_point_width_incr=.4, chin__chin_prominent_incr=.4),
}

# ---- Which faces can ever be seen. The kit covers the rest, and cloth over hidden skin only pokes through it.
stood = (flesh.fit(standard) - [0, standard[body, 1].min(), 0]) * scale
inside = {corner[0] for face in GROUPS['body'] for corner in face if BASE_UV[corner[1]][0] > .75 and BASE_UV[corner[1]][1] < .14}


def shown(face):
    ids = [corner[0] for corner in face]
    x, y, _ = stood[ids].mean(0)
    if all(hidden[i] for i in ids): return False
    return not (abs(x) < .3 and .8 < y < 1.27)


hidden = [all(i in shoes.hide for i in row) or all(i in inside for i in row) for row in flesh.on]
parts = {'skin': [face for face in flesh.faces if shown(face)], 'eye': eyes.faces, 'shoe': shoes.faces}
SHOE_BOX, EYE_BOX, PLAIN = (178, 392, 200), (440, 400, 128), (400, 410) # left, top, size in the picture, over skin that is never seen


def place(uv, box):
    left, top, size = box
    return np.column_stack([(left + uv[:, 0] * size) / SIZE, 1 - (top + (1 - uv[:, 1]) * size) / SIZE])


uv_of = {'skin': flesh.uv, 'eye': place(eyes.uv, EYE_BOX), 'shoe': place(shoes.uv, SHOE_BOX)}
weight_of = {'skin': flesh.weight(), 'eye': eyes.weight(), 'shoe': shoes.weight()}
corners, order, faces = {}, [], []
for kind, rows in parts.items():
    for face in rows:
        ids = []
        for corner in face:
            key = (kind, *corner)
            if key not in corners:
                corners[key] = len(order)
                order.append(key)
            ids.append(corners[key])
        for i in range(1, len(ids) - 1): faces.append((ids[0], ids[i], ids[i + 1]))
faces = np.array(faces)


SHOE_HEIGHT = shoes.fit(standard)[:, 1]


def sock_points():
    """The library's trainer has its sock drawn as a separate patch of the picture: the patch that reaches highest up the leg."""
    patch = list(range(len(shoes.uv)))
    def root(i):
        while patch[i] != i: i = patch[i]
        return i
    for face in shoes.faces:
        for corner in face[1:]: patch[root(corner[1])] = root(face[0][1])
    height = {}
    for face in shoes.faces:
        for point, spot in face: height[root(spot)] = max(height.get(root(spot), -9), SHOE_HEIGHT[point])
    best = max(height.values())
    return {spot for spot in range(len(shoes.uv)) if height.get(root(spot), -9) > best - .02}


SOCK = sock_points()
is_sock = np.array([kind == 'shoe' and spot in SOCK for kind, _, spot in order])


def posed(recipe, raised=1):
    raw = shape(**recipe)
    worn = {'skin': flesh.fit(raw, raised), 'eye': eyes.fit(raw), 'shoe': shoes.fit(raw)}
    floor = worn['shoe'][:, 1].min()
    return raw, floor, np.array([(worn[kind][i] - [0, floor, 0]) * scale for kind, i, _ in order])


raw, floor, points = posed({})
frame = joints((raw - [0, floor, 0]) * scale)

# Normals are worked out before the picture's seams split the surface, so no seam shows.
welded, back = np.unique(np.round(points, 5), axis=0, return_inverse=True)
back = back.ravel()
across = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]])
normal = np.zeros_like(welded)
for i in range(3): np.add.at(normal, back[faces[:, i]], across)
normal = (normal / np.maximum(1e-12, np.linalg.norm(normal, axis=1, keepdims=True)))[back]

uv = np.array([uv_of[kind][j] for kind, _, j in order])
weight = np.array([weight_of[kind][i] for kind, i, _ in order])

# ---- Joints that only players need. A bend in one step pinches the skin and a twist in one step wrings it like a sweet
# wrapper, so joints in between each take a part: half the bend at the elbow, knee and hip, and the roll of the arm in stages.
BENDS = {'olecranon': ('shoulder', 'elbow'), 'patella': ('thigh', 'knee'), 'seat': ('hips', 'thigh')}
EXTRA = [name + end for end in 'LR' for name in ('humerus', 'olecranon', 'twist', 'cuff', 'seat', 'patella')]
JOINTS = BONES + EXTRA
for end in 'LR':
    for name, source in dict(humerus='shoulder', olecranon='elbow', twist='elbow', cuff='wrist', seat='thigh', patella='knee').items(): frame[name + end] = frame[source + end]


def stages(weight, points):
    weight = np.column_stack([weight, np.zeros((len(weight), len(EXTRA)))])
    column = JOINTS.index
    for end in 'LR':
        near = (points[:, 0] > 0) == (end == 'L')
        for middle, pair in BENDS.items():
            one, two = (column(name if name == 'hips' else name + end) for name in pair)
            both = np.where(near, weight[:, one] + weight[:, two], 0)
            t = weight[:, two] / np.maximum(both, 1e-9)
            for name, part in ((one, 1 - 2 * t), (two, 2 * t - 1)): weight[near, name] = (both * np.clip(part, 0, 1))[near]
            weight[:, column(middle + end)] = both * (1 - np.abs(2 * t - 1))
        def along(a, b):
            line = frame[b + end] - frame[a + end]
            return ((points - frame[a + end]) @ line) / (line @ line)
        # The top of the arm swings without turning. The turn comes in towards the elbow, and the forearm's towards the wrist.
        still = weight[:, column('shoulder' + end)] * np.clip(1 - (along('shoulder', 'elbow') - .22) / .5, 0, 1)
        weight[:, column('humerus' + end)] = still
        weight[:, column('shoulder' + end)] -= still
        roll, fore = np.clip((along('elbow', 'wrist') - .04) / .84, 0, 1), weight[:, column('elbow' + end)].copy()
        weight[:, column('elbow' + end)] = fore * np.clip(1 - 2 * roll, 0, 1)
        weight[:, column('twist' + end)] = fore * (1 - np.abs(2 * roll - 1))
        weight[:, column('cuff' + end)] = fore * np.clip(2 * roll - 1, 0, 1)
    return weight


plain_weight, weight = weight, stages(weight, points)
top = np.argsort(-weight, axis=1)[:, :4]
share = np.take_along_axis(weight, top, 1)
share = np.round(share / share.sum(1, keepdims=True) * 255).astype(int)
share[:, 0] += 255 - share.sum(1)

# ---- Pictures. Where each picture dot sits on the body decides what is painted there.
def laid(points, uv, faces, size, kind_of):
    """For every dot of a picture, the place on the figure that it colours and the kind of thing found there."""
    place, kind = np.full((size, size, 3), np.nan), np.zeros((size, size), np.uint8)
    for a, b, c in faces:
        p = np.column_stack([uv[[a, b, c], 0] * size, (1 - uv[[a, b, c], 1]) * size])
        x0, y0 = np.floor(p.min(0) - 1.5).astype(int); x1, y1 = np.ceil(p.max(0) + 1.5).astype(int)
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(size, x1), min(size, y1)
        if x1 <= x0 or y1 <= y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        area = np.linalg.det(np.array([p[1] - p[0], p[2] - p[0]]))
        if abs(area) < 1e-9: continue
        u = ((gx - p[0, 0]) * (p[2, 1] - p[0, 1]) - (gy - p[0, 1]) * (p[2, 0] - p[0, 0])) / area
        v = ((gy - p[0, 1]) * (p[1, 0] - p[0, 0]) - (gx - p[0, 0]) * (p[1, 1] - p[0, 1])) / area
        edge = 1.2 / max(1, abs(area) ** .5)
        inside_it = (u > -edge) & (v > -edge) & (u + v < 1 + edge)
        spot = points[a] + u[..., None] * (points[b] - points[a]) + v[..., None] * (points[c] - points[a])
        place[y0:y1, x0:x1][inside_it] = spot[inside_it]
        kind[y0:y1, x0:x1][inside_it] = kind_of[a]
    return place, kind


kinds = {'skin': 1, 'eye': 2, 'shoe': 3}
place_map, kind_map = laid(points, uv, faces, SIZE, [4 if is_sock[i] else kinds[order[i][0]] for i in range(len(order))])

linear = lambda image: np.where(image <= .04045, image / 12.92, ((image + .055) / 1.055) ** 2.4)
display = lambda light: np.where(light <= .0031308, light * 12.92, 1.055 * np.clip(light, 0, None) ** (1 / 2.4) - .055)
picture = lambda path, size=SIZE: linear(np.asarray(Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS), float) / 255)
soft = lambda values, radius: np.asarray(Image.fromarray(np.uint8(np.clip(values, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(radius)), float) / 255
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
grain = np.random.default_rng(7).random((SIZE, SIZE))
dark, light = picture(PACK / 'skins/young_african_male/young_darkskinned_male_diffuse.png'), picture(PACK / 'skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png')
X, Y, Z = np.moveaxis(np.nan_to_num(place_map), 2, 0)
skin_at, head_at = kind_map == 1, (kind_map == 1) & (Y > frame['neck'][1] + .03)
arms = skin_at & (np.abs(X) > .3) & (np.abs(X) < .5) & (Y > 1)

# Skin as a detail picture: 1.0 is the player's own colour, stored at .55 so that highlights have room.
ROOM = .55
tone = {name: np.median(image[arms], axis=0) for name, image in (('dark', dark), ('light', light))}
detail = {'dark': dark / tone['dark'], 'light': light / tone['light']}


# ---- Where hair grows, in metres on the head: brow 1.92, eyes 1.90, mouth 1.827, chin 1.78, ears from z .03 to .07.
def ramp(points): return lambda n: np.interp(n, *zip(*points))


def hairline(x, y, z):
    """How far inside a barber's hairline a point is: straight across the brow, square at the temple, round the ear and level at the nape."""
    front = np.where(np.abs(x) < .062, y - (1.969 - (np.abs(x) / .062) ** 4 * .008), y - 1.961)
    temple = ramp([(1.865, .083), (1.9, .087), (1.93, .101), (1.961, .119), (1.975, .3)])(y) - z
    ear = np.maximum(y - ramp([(.02, 1.9), (.045, 1.921), (.066, 1.917), (.074, 1.9), (.08, 1.866)])(z), .026 - z)
    nape = y - ramp([(-.05, 1.838), (-.01, 1.838), (.02, 1.855), (.03, 1.86)])(z)
    behind = np.minimum(np.minimum(temple, ear), nape)
    return np.maximum(front, behind)


def scalp_at(x, y, z):
    fade = .45 + .55 * step(1.862, 1.945, y)
    return step(-.0012, .0022, hairline(x, y, z)) * np.maximum(fade, step(1.95, 1.97, y))


def beard_at(x, y, z):
    side = np.abs(x)
    cheek = ramp([(.06, 1.872), (.085, 1.864), (.12, 1.845), (.145, 1.8385), (.2, 1.8385)])(z) - y
    lip = 1.8535 - ramp([(0, 0), (.02, .001), (.034, .012)])(side) - y
    top = np.where((side < .036) & (z > .13), np.maximum(cheek, np.minimum(lip, .036 - side)), cheek)
    mouth = np.hypot(x / .0305, (y - 1.8265) / .0162) - 1
    under = y - ramp([(.05, 1.80), (.085, 1.782), (.1, 1.768), (.13, 1.774), (.2, 1.774)])(z)
    grown = np.minimum(np.minimum(top, under), z - ramp([(1.78, .082), (1.82, .073), (1.875, .069)])(y))
    return step(-.004, .011, grown) * np.where(z > .12, step(0, .09, mouth), 1)


def brow_at(x, y, z):
    side = np.abs(x)
    middle, half = ramp([(.011, 1.9148), (.022, 1.9185), (.036, 1.9222), (.046, 1.9198), (.054, 1.9142)])(side), ramp([(.009, .001), (.013, .0036), (.034, .0034), (.047, .0022), (.056, .0003)])(side)
    return step(0, .0014, half - np.abs(y - middle)) * (z > .1) * (side > .008) * (side < .057)


# The dark skin has cropped hair painted on it. The skin under it comes from the light one, so any haircut can go on top.
bare = soft(np.where(head_at, step(-.034, -.02, hairline(X, Y, Z)), 0), 4)[..., None]
for name, image in detail.items():
    # Ease each photograph's own colour cast towards the player's skin, most of all under the hair.
    grey = image.mean(2, keepdims=True)
    detail[name] = grey + (image - grey) * .55
broad = np.stack([soft(np.clip(detail['light'][..., i] / 2, 0, 1), 26) * 2 for i in range(3)], 2)
crown = np.clip(detail['light'] / np.maximum(broad, .1), 0, 1.8) * .93
detail['light'] = detail['light'] * (1 - bare) + crown * bare
detail['dark'] = detail['dark'] * (1 - bare) + crown * bare

hair_grain = soft(grain, .8)
hair_grain = (hair_grain - hair_grain.min()) / np.ptp(hair_grain)
mask = np.where(head_at, np.maximum(np.maximum(scalp_at(X, Y, Z), beard_at(X, Y, Z)), brow_at(X, Y, Z)) * (.58 + .42 * hair_grain), 0)

# ---- Trainers: an original design, painted by place on the foot. The mask picks out the second colour.
shoe, turn = kind_map >= 3, {end: frame['toe' + end] - frame['ankle' + end] for end in 'LR'}
forward = np.where(X > 0, np.arctan2(turn['L'][0], turn['L'][2]), np.arctan2(turn['R'][0], turn['R'][2]))
dx, dz = X - np.where(X > 0, frame['ankleL'][0], frame['ankleR'][0]), Z - frame['ankleL'][2]
along, out = dx * np.sin(forward) + dz * np.cos(forward), (dx * np.cos(forward) - dz * np.sin(forward)) * np.sign(X)
sole_top = ramp([(-.09, .040), (-.05, .036), (.05, .028), (.13, .028), (.2, .036)])(along)
sock = kind_map == 4
upper = shoe & ~sock & (Y > sole_top)
# A heel in the second colour, curving up to the ankle, and a toe guard. No stripes along the side: too many makers own those.
back = upper & (along < -.028 - (Y - .03) * .35)
toe = upper & (along > .185) & (Y < .062)
laces = upper & (np.abs(out - .004) < .019) & (along > .062) & (along < .142) & (np.mod(along, .0155) < .0075)
mask = np.where(shoe, soft((~sock & (~upper | back | toe | laces)).astype(float), .8), mask)
shade = np.ones((SIZE, SIZE))
shade[shoe] = .93 + .1 * grain[shoe]
shade[upper & (Y < sole_top + .004)] *= .5
shade[shoe & ~upper & ~sock & (Y < .012)] *= .62
shade[upper & (np.abs(np.abs(out - .004) - .023) < .0016) & (along > .05) & (along < .15)] *= .6
shade[upper & (np.abs(along + .028 + (Y - .03) * .35) < .0014)] *= .6
shade[sock] *= .9 + .12 * (np.mod(np.arctan2(dz, dx)[sock] * 14, 1) > .4)
eye = picture(PACK / 'eyes/materials/brown_eye.png', EYE_BOX[2])


def finish(values):
    sheet = np.clip(values * ROOM, 0, 1)
    sheet[shoe] = ROOM * shade[shoe][:, None]
    left, top, size = EYE_BOX
    sheet[top:top + size, left:left + size] = np.clip(eye * ROOM * 1.4, 0, 1)
    sheet[PLAIN[1]:PLAIN[1] + 16, PLAIN[0]:PLAIN[0] + 16] = ROOM
    # Spread colour past each edge so that a distant, blurred copy of the picture never picks up the background.
    empty = kind_map == 0
    empty[PLAIN[1]:PLAIN[1] + 16, PLAIN[0]:PLAIN[0] + 16] = False
    _, near = cKDTree(np.argwhere(~empty)).query(np.argwhere(empty))
    sheet[empty] = sheet[~empty][near]
    return Image.fromarray(np.uint8(np.round(display(sheet) * 255)))


# ---- Joints. At rest every limb of the game's skeleton hangs straight down; the library's figure stands arms out.
def swing(a, b):
    """The shortest turn that takes direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    axis, cos = np.cross(a, b), a @ b
    cross = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]])
    return np.eye(3) + cross + cross @ cross / (1 + cos)


def hanging(frame):
    down, turned = np.array([0, -1., 0]), {name: np.eye(3) for name in BONES}
    for end in 'LR':
        for chain in (['shoulder', 'elbow', 'wrist', 'fingers', 'tips', 'end'], ['thigh', 'knee', 'ankle']):
            so_far = np.eye(3)
            for name, after in zip(chain, chain[1:]):
                so_far = so_far @ swing(down, so_far.T @ (frame[after + end] - frame[name + end]))
                turned[name + end] = so_far
        turned['deltoid' + end] = turned['shoulder' + end]
        along = frame['toe' + end] - frame['ankle' + end]
        turned['ankle' + end] = turned['toe' + end] = swing(np.array([0, 0, 1.]), np.array([along[0], 0, along[2]]))
    return turned


turned = hanging(frame)
for end in 'LR':
    for name, source in dict(humerus='shoulder', olecranon='elbow', twist='elbow', cuff='elbow', seat='thigh', patella='knee').items(): turned[name + end] = turned[source + end]

# The way each palm faces and the axis its fingers close around, seen from the resting hand.
grip = {}
for end in 'LR':
    wrist, index, little = frame['wrist' + end], *[joint((raw - [0, floor, 0]) * scale, f'finger{n}-1.{end}') for n in (2, 5)]
    palm = np.cross(index - wrist, little - wrist)
    curl = (frame['end' + end] - frame['tips' + end]) / np.linalg.norm(frame['end' + end] - frame['tips' + end]) - (frame['tips' + end] - frame['fingers' + end]) / np.linalg.norm(frame['tips' + end] - frame['fingers' + end])
    palm = turned['wrist' + end].T @ (palm * np.sign(palm @ curl))
    palm[1] = 0
    grip[end] = palm / np.linalg.norm(palm)


def girth(points):
    """How far the bare body reaches from its middle, by height and direction: the trunk, then a thigh. The kit is cut to these."""
    kept = skin_weight.argmax(1)
    trunk = np.isin(kept, [BONES.index(name) for name in ('hips', 'spine', 'chest', 'neck', 'clavicleL', 'clavicleR', 'thighL', 'thighR')])
    trunk[[i for i in range(len(BASE)) if i not in on_body]] = False
    tables = []
    for legs in (False, True):
        use = points[trunk & ((points[:, 0] > 0) | (not legs))]
        middle = lambda y: (frame['thighL'][0] + (frame['thighL'][1] - y) / (frame['thighL'][1] - frame['kneeL'][1]) * (frame['kneeL'][0] - frame['thighL'][0])) if legs else 0 * y
        x, z = use[:, 0] - middle(use[:, 1]), use[:, 2] - .01
        turn_of, far = np.arctan2(z, x) % (2 * np.pi), np.hypot(x, z)
        for y in GIRTH_ROWS:
            for i in range(GIRTH_TURNS):
                off = np.abs((turn_of - i / GIRTH_TURNS * 2 * np.pi + np.pi) % (2 * np.pi) - np.pi)
                near = np.exp(-((use[:, 1] - y) / .018) ** 2 - (off / .14) ** 2)
                tables.append((near * far).sum() / near.sum() if near.sum() > .05 else 0)
    tables = np.reshape(tables, (2, len(GIRTH_ROWS), GIRTH_TURNS))
    # Where the arms and legs join, the trunk has no surface of its own. Carry the nearest measured height across.
    for part in tables:
        for turn in part.T:
            known = np.where(turn > 0)[0]
            for row in np.where(turn <= 0)[0]: turn[row] = turn[known[np.abs(known - row).argmin()]]
    return tables


ARMPIT, COLUMNS, CLIMB, CELL = 1.478, np.arange(0, .2101, .01), 14, .003


def drape(points):
    """The path cloth takes from the armpit up and over the shoulder, front and back, for each strip across the chest."""
    kept, wide, high = skin_weight.argmax(1), 72, 128
    skip = [BONES.index(name) for name in ('head', 'elbowL', 'wristL')]
    far = {1: np.full((high, wide), -9.), -1: np.full((high, wide), 9.)}
    for face in GROUPS['body']:
        ids = [corner[0] for corner in face]
        q = points[ids]
        if q[:, 0].max() < -.01 or q[:, 1].max() < 1.42 or q[:, 1].min() > 1.8 or q[:, 0].min() > .22 or any(kept[i] in skip for i in ids): continue
        # Faces here are about a centimetre across, so a fine sprinkle over each one fills every cell under it.
        a, b = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 9))
        spot = (1 - a)[..., None] * ((1 - b)[..., None] * q[0] + b[..., None] * q[-1]) + a[..., None] * ((1 - b)[..., None] * q[1] + b[..., None] * q[2])
        col, row = np.round(spot[..., 0] / CELL).astype(int).ravel(), np.round((spot[..., 1] - 1.42) / CELL).astype(int).ravel()
        ok = (col >= 0) & (col < wide) & (row >= 0) & (row < high)
        np.maximum.at(far[1], (row[ok], col[ok]), spot[..., 2].ravel()[ok])
        np.minimum.at(far[-1], (row[ok], col[ok]), spot[..., 2].ravel()[ok])
    table, first = [], int(round((ARMPIT - 1.42) / CELL))
    crest = [max(np.where(np.abs(far[1][:, c]) < 5)[0], default=0) for c in range(wide)]
    neck = int(round(.088 / CELL))
    crest[:neck] = [crest[neck]] * neck
    crest = np.round(gaussian_filter(np.array(crest, float), 2)).astype(int)
    for face in (1, -1):
        sheet = far[face].copy()
        for c in range(wide):
            good = np.where(np.abs(sheet[:, c]) < 5)[0]
            sheet[:, c] = np.interp(np.arange(high), good, sheet[good, c])
        # Cloth spans a hollow instead of dipping into it.
        eased = gaussian_filter(sheet, (4, 4), mode='nearest')
        sheet = gaussian_filter(np.maximum(sheet, eased) if face > 0 else np.minimum(sheet, eased), .8, mode='nearest')
        for x in COLUMNS:
            c = min(wide - 1, int(round(x / CELL)))
            up = np.arange(first, max(first + 3, crest[c]) + 1)
            path = np.column_stack([1.42 + up * CELL, sheet[np.minimum(up, high - 1), c]])
            if c >= neck: path = np.vstack([path, [path[-1, 0] + .001, np.mean([far[s][min(up[-1], high - 1), c] for s in (1, -1)])]]) if abs(far[1][up[-1], c]) < 5 else path
            gone = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(path, axis=0).T))])
            table += [np.interp(np.linspace(0, gone[-1], CLIMB), gone, path[:, i]) for i in (0, 1)]
    return np.reshape(table, (2, len(COLUMNS), 2, CLIMB))


GIRTH_ROWS, GIRTH_TURNS, on_body = np.arange(.6, 1.801, .025), 32, set(body)
moves, bare = {}, {}
for name, recipe in people.items():
    if name.startswith('face'):
        # A face ends in the neck. Cutting it off sharply would leave a ledge across the shoulders.
        moves[name] = (posed(recipe)[2] - points) * (step(1.70, 1.80, points[:, 1]) * step(.125, .1, np.abs(points[:, 0])))[:, None]
        continue
    whole, ground, shaped = posed(recipe)
    if name == 'base': girths, drapes = girth((whole - [0, ground, 0]) * scale), drape((whole - [0, ground, 0]) * scale)
    bare[name] = (flesh.fit(whole) - [0, ground, 0]) * scale
    if name != 'base': moves[name] = shaped - points
# How far the muscles stand out from the smooth body under them.
moves['defined'] = points - posed({}, 0)[2]

# ---- The kit. Its panels are cut from the outline that every club's kit picture shares, sewn round the body, and left to hang until
# they settle. So the vest falls from the chest and the shoulder blades, and gathers where the shorts hold it in, as cloth does.
WAIST, HEM, TUCK, CROTCH = 1.155, .648, 1.06, .94
SKIN = np.array([(face[0][0], face[i][0], face[i + 1][0]) for face in flesh.faces for i in range(1, len(face) - 1)])
# Outlines in the picture, which is 280 dots wide and 640 high: how far the cloth reaches from the middle at each row.
vest_edge = ramp([(128, 95.5), (160, 90), (192, 87), (224, 86), (256, 90), (288, 93), (326, 95)])
shorts_edge = ramp([(368, 87), (384, 93), (400, 97.5), (432, 104), (464, 109), (496, 114), (528, 118), (560, 121.5), (592, 124), (612, 126)])
inside_leg = ramp([(510, 0), (528, 4), (560, 8), (592, 12.5), (612, 15)])
shoulder_seam = ramp([(0, 17), (20, 15), (40, 10), (45, 9.5), (50, 12), (60, 16.5), (70, 19.5), (75, 21), (100, 23)])
armhole = ramp([(9, 60), (20, 68.5), (52, 69), (64, 70.5), (76, 72.5), (92, 76), (108, 80), (118, 82.5), (126, 85), (132, 87.5), (137, 90.5), (140.5, 95), (142, 130)])


def around(leg, y, angle):
    """How far the body reaches from the middle of the trunk or of a thigh, at a height and in a direction."""
    row, turn = np.clip((y - GIRTH_ROWS[0]) / .025, 0, len(GIRTH_ROWS) - 1.001), angle / (2 * np.pi) % 1 * GIRTH_TURNS
    r, t = np.floor(row).astype(int), np.floor(turn).astype(int)
    at = lambda a, b: girths[int(leg)][a, b % GIRTH_TURNS]
    return (at(r, t) * (1 - turn + t) + at(r, t + 1) * (turn - t)) * (1 - row + r) + (at(r + 1, t) * (1 - turn + t) + at(r + 1, t + 1) * (turn - t)) * (row - r)


def over(x, back, up):
    """The way over the shoulder: height and depth of the body, `up` from 0 at the armpit to 1 at the seam on top."""
    column, rung = min(len(COLUMNS) - 1.001, abs(x) / .01), min(CLIMB - 1.001, up * (CLIMB - 1))
    a, b, way = int(column), int(rung), drapes[int(back)]
    low, high = (way[a, :, n] * (1 - column + a) + way[a + 1, :, n] * (column - a) for n in (b, b + 1))
    return low * (1 - rung + b) + high * (rung - b)


def walk(radius, start, stop, middle=0):
    """Goes round part of the body at one height, by the length of cloth used."""
    angle = np.linspace(start, stop, 41)
    path = np.column_stack([middle + np.cos(angle) * radius(angle), .01 + np.sin(angle) * radius(angle)])
    gone = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(path, axis=0).T))])
    return gone[-1], lambda share: np.array([np.interp(np.clip(share, 0, 1) * gone[-1], gone, path[:, k]) for k in (0, 1)])


# Print keeps its true width across the front of the body. The plain panel at the side takes up the rest.
spread = lambda dots, edge, length, dot: dots * dot / length + (1 - edge * dot / length) * (dots / edge) ** 5
ellipse = lambda rx, rz, angle: rx * rz / np.hypot(rz * np.cos(angle), rx * np.sin(angle))
cloth_at, cloth_paint, cloth_spot, cloth_faces = [], [], [], []


def sew(rows, back, flip=False):
    """A sheet of cloth. Each point has its place, its [dots from the middle, row] in the picture, and its [tube, turn, row] in the net below."""
    first, wide = len(cloth_at), len(rows[0])
    for row in rows:
        for at, paint, spot in row:
            cloth_at.append(at); cloth_paint.append((*paint, back)); cloth_spot.append(spot)
    for r in range(len(rows) - 1):
        for i in range(wide - 1):
            a = first + r * wide + i
            b = a + wide
            # Every other square is split the other way, so that the cloth folds as easily to either side.
            pair = [(a, b, a + 1), (b, b + 1, a + 1)] if (r + i) % 2 else [(a, b, b + 1), (a, b + 1, a + 1)]
            cloth_faces.extend(pair if back == flip else [three[::-1] for three in pair])


HALF, ACROSS, UP, DOWN, LEG, FALL = .199, 36, 24, 24, 24, 32 # half the width of the chest, then how finely each panel is divided


def vest_round(y, angle):
    body = around(False, np.full_like(angle, y - .008), angle) + .008
    fall = around(False, np.full_like(angle, 1.5), angle) * (1 - .07 * step(0, .3, ARMPIT - y))
    return np.maximum(body, body + (fall - body) * step(WAIST - .02, WAIST + .09, y))


def seat_round(y, angle):
    return np.maximum(np.maximum(vest_round(max(y, 1.03), angle) + .008, around(False, np.full_like(angle, max(y, 1)), angle) + .014), ellipse(.178, .135, angle))


for back in (False, True):
    side, columns, rows = -1 if back else 1, np.linspace(-1, 1, ACROSS + 1), []
    for up in np.linspace(1, 0, UP + 1):
        row = []
        for t in columns:
            y, z = over(t * HALF, back, up) if up < 1 else (over(t * HALF, False, 1) + over(t * HALF, True, 1)) / 2
            crest = shoulder_seam(abs(t) * 95)
            row.append(((t * HALF, y, z), (side * t * 95, 128 + (crest - 128) * np.clip((y - ARMPIT) / (over(t * HALF, back, 1)[0] - ARMPIT), 0, 1)), (0, 0, -1)))
        rows.append(row)
    start = np.array([at for at, _, _ in rows[-1]])
    for n, y in enumerate(np.linspace(ARMPIT, TUCK, DOWN + 1)[1:], 1):
        drop, row = n / DOWN, []
        edge, close = 95 + (vest_edge(128 + drop * 197) - 98) * step(0, .1, drop), step(0, .017, ARMPIT - y)
        ends = [walk(lambda angle: vest_round(y, angle), side * np.pi / 2, stop) for stop in (0, side * np.pi)]
        for i, t in enumerate(columns):
            length, at = ends[int(t < 0)]
            x, z = at(spread(abs(t) * edge, edge, length, HALF / 95))
            row.append(((start[i, 0] + (x - start[i, 0]) * close, y, start[i, 2] + (z - start[i, 2]) * close), (side * t * edge, 128 + drop * (197 + (1 - t * t) * 19)), (0, (2 - t if back else t) / 4 + .25, n)))
        rows.append(row)
    sew(rows, back)

# The shorts start as one ring round the hips and part into two legs at the crotch.
hip, knee = frame['thighL'], frame['kneeL']
for back in (False, True):
    for s in (1, -1):
        side, out, rows = -1 if back else 1, 0 if s > 0 else np.pi, []
        for n, y in enumerate(np.linspace(WAIST, HEM, FALL + 1)):
            line = 353 + n / FALL * 255
            outer, inner = shorts_edge(line) - 4, max(0, inside_leg(line) + 3 * step(470, 500, line))
            low, parted, middle = step(0, .3, .95 - y), step(0, 1.05 - CROTCH, 1.05 - y), s * (hip[0] + (hip[1] - y) / (hip[1] - knee[1]) * (knee[0] - hip[0]))
            length, hips = walk(lambda angle: seat_round(y, angle), side * np.pi / 2, side * out)

            def leg_round(angle):
                flat = angle if s > 0 else side * np.pi - angle
                return np.maximum(around(True, np.full_like(angle, y), flat) + .012, ellipse(.102 + .004 * low, .13 - .008 * low, flat))
            _, leg = walk(leg_round, side * (np.pi - out), side * out, middle)
            (seam_x, seam_z), closed, row = leg(0), 1 - step(0, .07, CROTCH - y), []
            for t in np.linspace(0, 1, LEG + 1):
                (hx, hz), (lx, lz), within = hips(spread(outer * t, outer, length, .0021)), leg(t), (1 - t) ** 3
                # Both legs meet at one line under the body, so there is never a gap to see through.
                x, z = hx + (lx - seam_x * within * closed - hx) * parted, hz + (lz - seam_z * within - hz) * parted
                row.append(((x, y, z), (side * s * (inner + (outer - inner) * t), line), (1 if s > 0 else 2, (-t if back else t) / 2 % 1, n)))
            rows.append(row)
        sew(rows, back, flip=s < 0)


def within_pattern(paint, spot):
    """How far inside the armholes and the collar a point of the vest is, in dots. Everything else counts as well inside."""
    dots, row, back = paint.T
    front = np.where(row < 78, (np.hypot(dots / 46.5, (row - 8) / 64.5) - 1) * 46, 99)
    neck = np.where(back > 0, row - 24 + 14.5 * (np.abs(dots) / 46.5) ** 2.4, front)
    return np.where(spot[:, 0] == 0, np.minimum(np.where(row < 141, armhole(row) - np.abs(dots), 99), neck), 99)


def cut(points, paint, spot, faces):
    """Triangles that cross the pattern's outline are cut along it, so an edge of cloth is as smooth as its curve."""
    depth, sheets, made, new, kept = within_pattern(paint, spot), (points, paint, spot), {}, [[], [], []], []

    def between(a, b):
        key = (min(a, b), max(a, b))
        if key not in made:
            low, high, (a, b) = 0., 1., key
            for _ in range(24):
                half = (low + high) / 2
                if (within_pattern(paint[a:a + 1] * (1 - half) + paint[b:b + 1] * half, spot[a:a + 1])[0] > 0) == (depth[a] > 0): low = half
                else: high = half
            made[key] = len(points) + len(new[0])
            for store, sheet in zip(new, sheets): store.append(sheet[a] * (1 - low) + sheet[b] * low)
        return made[key]
    for a, b, c in faces:
        inside = [depth[i] > 0 for i in (a, b, c)]
        if all(inside): kept.append((a, b, c))
        elif any(inside):
            while not (depth[a] > 0 and depth[c] <= 0): a, b, c = b, c, a
            if depth[b] > 0:
                p, q = between(b, c), between(a, c)
                kept += [(a, b, p), (a, p, q)]
            else: kept.append((a, between(a, b), between(a, c)))
    used, faces = np.unique(np.array(kept), return_inverse=True)
    return *(np.vstack([sheet, more])[used] for sheet, more in zip(sheets, new)), faces.reshape(-1, 3)


cloth_at, cloth_paint, cloth_spot, cloth_faces = cut(*(np.array(rows, float) for rows in (cloth_at, cloth_paint, cloth_spot)), cloth_faces)
# Points that share a place are one point of the cloth, whichever panels meet there.
_, first, sewn = np.unique(np.round(cloth_at, 4) + 0., axis=0, return_index=True, return_inverse=True)
sewn = sewn.ravel()
flat, is_vest, web = cloth_at[first], cloth_spot[first, 0] == 0, sewn[cloth_faces]
web = web[(web[:, 0] != web[:, 1]) & (web[:, 1] != web[:, 2]) & (web[:, 0] != web[:, 2])]


def links(faces):
    """Every edge, and for every fold line the two points that face each other over it."""
    edges, facing = {}, []
    for face in faces:
        for k in range(3):
            key, far = tuple(sorted((face[k], face[(k + 1) % 3]))), face[(k + 2) % 3]
            if key in edges: facing.append((edges[key], far))
            else: edges[key] = far
    return np.array(list(edges)), np.array([pair for pair in facing if pair[0] != pair[1]])


def apart(pairs):
    """Sorts links into groups in which no point appears twice, so that a whole group can be put right at once."""
    busy, group = {}, []
    for a, b in pairs:
        used, n = busy.setdefault(a, set()) | busy.setdefault(b, set()), 0
        while n in used: n += 1
        busy[a].add(n); busy[b].add(n); group.append(n)
    return [np.where(np.array(group) == n)[0] for n in range(max(group) + 1)]


edge, bend = links(web)
pair = np.vstack([edge, bend])
groups = [(ids, 1.) for ids in apart(edge)] + [(ids + len(edge), .08) for ids in apart(bend)]


def lengths():
    """Real kit is wider than the body in it. The spare cloth is what makes the folds."""
    way, y, vest = flat[pair[:, 0]] - flat[pair[:, 1]], flat[pair, 1].mean(1), is_vest[pair[:, 0]]
    wide = np.where(vest, 1.03 + .16 * step(.02, .2, ARMPIT - y), 1.05 + .08 * step(0, .03, WAIST - .03 - y) * step(.95, 1.06, y))
    tall = np.where(vest, 1.01 - .045 * step(1.34, 1.26, y), 1.02)
    return np.hypot(np.hypot(way[:, 0], way[:, 2]) * wide, way[:, 1] * tall)


rest = lengths()
# The waistband holds the shorts up and the vest in.
held = np.where(is_vest, flat[:, 1] < WAIST - .03, flat[:, 1] > WAIST - .032)
loose, middle = (~held).astype(float), ~is_vest & (np.abs(flat[:, 0]) < 1e-6)
legged = np.where(~is_vest & (flat[:, 1] < CROTCH - .005) & ~middle, np.sign(flat[:, 0]), 0)
sharing = np.maximum(1, loose[pair[:, 0]] + loose[pair[:, 1]])
flesh_weight = stages(flesh.weight(), bare['base'])
solid = (flesh_weight[:, [JOINTS.index(name + end) for end in 'LR' for name in ('olecranon', 'elbow', 'twist', 'cuff', 'wrist', 'fingers', 'tips')]].sum(1) < .3) & (np.abs(bare['base'][:, 1] - 1.125) < .625)


def outward(points, faces):
    across, out = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]]), np.zeros_like(points)
    for i in range(3): np.add.at(out, faces[:, i], across)
    return out / np.maximum(1e-12, np.linalg.norm(out, axis=1, keepdims=True))


def clearance(x, points, out, tree):
    """How far outside the skin each point of the cloth is, and which way is out."""
    far, near = tree.query(x, k=4)
    share = 1 / (far ** 2 + 1e-7)
    share /= share.sum(1, keepdims=True)
    way = (out[near] * share[..., None]).sum(1)
    return (np.einsum('ijk,ijk->ij', x[:, None] - points[near], out[near]) * share).sum(1), way / (np.linalg.norm(way, axis=1, keepdims=True) + 1e-9)


def hang(x, body, rest, moments):
    """Position based dynamics: let the cloth fall a little, then put every length and every contact right, and again."""
    out, x, speed = outward(body, SKIN)[solid], x.copy(), np.zeros_like(x)
    points = body[solid]
    ring = np.where(held & ~is_vest)[0]
    tree, band = cKDTree(points), cKDTree(x[ring])
    for _ in range(moments):
        before = x.copy()
        speed = speed * .94 - [0, .0004, 0]
        x += speed * loose[:, None]
        for turn in range(12):
            for ids, stiff in groups:
                i, j = pair[ids].T
                way = x[j] - x[i]
                long = np.sqrt((way * way).sum(1)) + 1e-9
                # Cloth fights being stretched far more than being pushed together. That is why it folds.
                way *= ((long - rest[ids]) / long * stiff * np.where(long > rest[ids], 1, .35) / sharing[ids])[:, None]
                x[i] += way * loose[i, None]
                x[j] -= way * loose[j, None]
            if turn % 4 < 3: continue
            deep, way = clearance(x, points, out, tree)
            push = np.maximum(0, np.where(is_vest, .0055, np.where(x[:, 1] > 1, .012, .009)) - deep) * loose
            x += way * push[:, None]
            x[:, 0] = np.where(legged > 0, np.maximum(x[:, 0], .004), np.where(legged < 0, np.minimum(x[:, 0], -.004), np.where(middle, 0, x[:, 0])))
            # What is inside the waistband stays inside it.
            tucked = np.where(is_vest & (x[:, 1] < WAIST) & ~held)[0]
            _, close = band.query(x[tucked])
            wide, most = np.hypot(x[tucked, 0], x[tucked, 2] - .01), np.hypot(x[ring][close, 0], x[ring][close, 2] - .01) - .005
            x[tucked] = [0, 0, .01] + (x[tucked] - [0, 0, .01]) * np.column_stack([np.minimum(1, most / wide), np.ones(len(tucked)), np.minimum(1, most / wide)])
        speed = x - before
        speed[push > 0] *= .35
        speed *= np.minimum(1, .02 / np.maximum(np.linalg.norm(speed, axis=1, keepdims=True), 1e-9))
    return x


ONCE = np.unique(np.sort(np.vstack([web[:, [0, 1]], web[:, [1, 2]], web[:, [2, 0]]]), axis=1), axis=0, return_counts=True)
rim = ONCE[0][ONCE[1] == 1]
beside = np.vstack([edge, edge[:, ::-1]])
beside_count = np.maximum(1, np.bincount(beside[:, 0], minlength=len(flat)))[:, None]


def eased(values, rounds, amount, still):
    for _ in range(rounds):
        total = np.zeros_like(values)
        np.add.at(total, beside[:, 0], values[beside[:, 1]])
        values = values + (total / beside_count - values) * amount * still[:, None]
    return values


def dressed(name):
    """The kit in this build's size, moved from the ordinary body to this one a little at a time so that its folds stay where they are."""
    a, b = bare['base'], bare[name]
    if name == 'base': return hang(flat + np.random.default_rng(3).normal(0, .002, flat.shape) * loose[:, None], a, rest, 120)
    def round_at(points, y):
        near = points[solid & (np.abs(points[:, 1] - y) < .02) & (np.abs(points[:, 0]) < .25)]
        return np.ptp(near[:, 0]) + np.ptp(near[:, 2])
    x, way = worn_base.copy(), worn_base[pair[:, 0]] - worn_base[pair[:, 1]]
    size = np.where(is_vest[pair[:, 0]], round_at(b, 1.45) / round_at(a, 1.45), round_at(b, 1.02) / round_at(a, 1.02))
    larger = rest * (1 + (size - 1) * np.hypot(way[:, 0], way[:, 2]) / (np.linalg.norm(way, axis=1) + 1e-9))
    _, near = cKDTree(a[solid]).query(flat[held], k=6)
    shift = (b - a)[solid][near].mean(1)
    for n in range(40):
        x[held] += shift / 40
        x = hang(x, a + (b - a) * (n + 1) / 40, larger, 1)
    return hang(x, b, larger, 40)


worn_base = dressed('base')
with multiprocessing.get_context('fork').Pool(4) as pool: worn = {'base': worn_base, **dict(zip(list(bare)[1:], pool.map(dressed, list(bare)[1:])))}
on_rim = np.zeros(len(flat), bool)
on_rim[rim] = True
worn = {name: eased(x, 2, .35, ~on_rim & ~middle) for name, x in worn.items()}

# The cloth moves with the skin beside it. An arm lifts the edge of a vest a little, but does not carry it away.
arm = [JOINTS.index(name + end) for end in 'LR' for name in ('deltoid', 'humerus', 'shoulder')]
far, near = cKDTree(bare['base'][solid]).query(worn_base, k=8)
pull = (flesh_weight[solid][near] / (far[..., None] + .004)).sum(1)
keep = np.zeros(len(JOINTS))
keep[[JOINTS.index(name) for name in ('hips', 'spine', 'chest', 'neck', 'clavicleL', 'clavicleR')] + arm] = 1
shorts_keep = np.isin(JOINTS, ['hips', *[name + end for end in 'LR' for name in ('seat', 'thigh', 'patella')]])
pull *= np.where(is_vest[:, None], keep, shorts_keep)
pull /= pull.sum(1, keepdims=True)
carried = pull[:, arm].sum(1)
pull[:, arm] *= (np.minimum(carried, .45) / np.maximum(carried, 1e-9))[:, None]
pull /= pull.sum(1, keepdims=True)
pull = eased(pull, 14, .5, np.ones(len(flat)))

# Turned edges give the cloth a thickness wherever it ends: over the rim, then a finger's width back up the inside.
rims = {tuple(ends) for ends in rim if not held[ends].any()}
turned_at, hem_faces, folds = {}, [], []
for face in cloth_faces:
    for i, j in zip(face, np.roll(face, -1)):
        if tuple(sorted((sewn[i], sewn[j]))) not in rims: continue
        for n in (i, j):
            if n not in turned_at:
                turned_at[n] = len(cloth_at) + len(folds)
                folds += [n] * 3
        before, after = [i, *range(turned_at[i], turned_at[i] + 3)], [j, *range(turned_at[j], turned_at[j] + 3)]
        for k in range(3): hem_faces += [(after[k], before[k], before[k + 1]), (after[k], before[k + 1], after[k + 1])]
made_from = np.concatenate([np.arange(len(cloth_at)), folds]).astype(int)
kit_faces = np.vstack([cloth_faces, hem_faces])


def finished(x):
    out, inward = outward(x, web), np.zeros_like(x)
    for face in web:
        for a, b, c in (face, np.roll(face, -1), np.roll(face, -2)):
            if tuple(sorted((a, b))) in rims:
                along = (x[b] - x[a]) / (np.linalg.norm(x[b] - x[a]) + 1e-9)
                way = x[c] - x[a] - along * ((x[c] - x[a]) @ along)
                inward[[a, b]] += way / (np.linalg.norm(way) + 1e-9)
    inward -= out * np.einsum('ij,ij->i', inward, out)[:, None]
    inward /= np.linalg.norm(inward, axis=1, keepdims=True) + 1e-9
    n = sewn[folds]
    ahead, under = np.tile([-.0014, 0, .012], len(folds) // 3)[:, None], np.tile([.0016, .0032, .0038], len(folds) // 3)[:, None]
    return np.vstack([x[sewn], x[n] + inward[n] * ahead - out[n] * under])


kit_at = {name: finished(x) for name, x in worn.items()}
kit_weight = pull[sewn][made_from]
kit_uv = np.column_stack([cloth_paint[:, 2] / 2 + .25 + cloth_paint[:, 0] / 560, 1 - cloth_paint[:, 1] / 640])[made_from]

# A coarse net over the loose parts: the vest from the chest down, then each leg of the shorts. The game moves the net as cloth
# and the rest of the kit goes with it.
ROUND, NET = 24, [(4, 2), (11, 3), (11, 3)] # points in a ring, then the first row of each net and the rows from one ring to the next
RINGS = 8
tube, turned_by, fallen = cloth_spot.T
spot_at = {(int(t), round(u * 240), round(n)): i for i, (t, u, n) in reversed(list(enumerate(cloth_spot))) if n >= 0}
net = [spot_at[t, k * 10, start + ring * by] for t, (start, by) in enumerate(NET) for ring in range(RINGS) for k in range(ROUND)]
ring_of = np.where(fallen < 0, 0, np.clip((fallen - np.array(NET)[tube.astype(int), 0]) / np.array(NET)[tube.astype(int), 1], 0, RINGS - 1))
kit_spot = np.round(np.column_stack([turned_by % 1 * 240, ring_of * 30, tube]))[made_from]
# How far each point of the net can move in before it meets the skin.
room = np.min([clearance(worn[name][sewn[net]], body[solid], outward(body, SKIN)[solid], cKDTree(body[solid]))[0] for name, body in bare.items()], axis=0)


# ---- Soft shade where light seldom reaches: under the chin, in the armpits, inside the collar and up the legs of the shorts.
def sprinkled(points, faces, apart=.004):
    """Points spread evenly enough over a surface to stand in for it."""
    a, b, c = (points[faces[:, i]] for i in range(3))
    many = np.maximum(1, np.ceil(np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2 / apart ** 2)).astype(int)
    which, chance = np.repeat(np.arange(len(faces)), many), np.random.default_rng(5).random((many.sum(), 2))
    chance = np.where(chance.sum(1, keepdims=True) > 1, 1 - chance, chance)
    return a[which] + (b - a)[which] * chance[:, :1] + (c - a)[which] * chance[:, 1:]


def open_to_light(points, out, blockers, directions=128, cell=.007, reach=.3, near=.008):
    """How much of the light from all round reaches each point, from 0 to 1."""
    golden, lit, whole = np.pi * (3 - 5 ** .5), np.zeros(len(points)), np.zeros(len(points))
    for n in range(directions):
        up = 1 - 2 * (n + .5) / directions
        way = np.array([np.cos(golden * n) * (1 - up * up) ** .5, up, np.sin(golden * n) * (1 - up * up) ** .5])
        across = np.cross(way, [0, 0, 1] if abs(way[2]) < .9 else [1, 0, 0])
        across /= np.linalg.norm(across)
        plane = np.column_stack([across, np.cross(way, across)])
        spot, own = np.round((blockers @ plane + 2.5) / cell).astype(int), np.round((points @ plane + 2.5) / cell).astype(int)
        nearest = np.full(720 * 720, -9.)
        np.maximum.at(nearest, spot[:, 0] * 720 + spot[:, 1], blockers @ way)
        ahead = nearest[own[:, 0] * 720 + own[:, 1]] - (points + out * .006) @ way
        share = np.maximum(0, out @ way) * (1 + .5 * up) # more comes from the lamps than from the floor
        lit += share * np.where(ahead < near, 1, np.clip(ahead / reach, 0, 1) ** 2)
        whole += share
    return lit / np.maximum(whole, 1e-9)


kit_out = outward(kit_at['base'], kit_faces)
by_place = lambda points, out: (lambda back: (lambda total: total / np.maximum(1e-12, np.linalg.norm(total, axis=1, keepdims=True)))(np.column_stack([np.bincount(back, out[:, k]) for k in range(3)]))[back])(np.unique(np.round(points, 5), axis=0, return_inverse=True)[1].ravel())
kit_out = by_place(kit_at['base'], kit_out)
blockers = np.vstack([sprinkled(points, faces), sprinkled(kit_at['base'], cloth_faces)])
# Skin that lies wholly behind cloth is never drawn, so it can never show through. The lower thigh is kept: it can be seen from below.
in_sight = open_to_light(points, normal, sprinkled(kit_at['base'], cloth_faces), reach=1e9, near=-.004)
under = (in_sight < .04) & (np.abs(points[:, 0]) < .3) & (points[:, 1] > .84) & (points[:, 1] < 1.62)
shade_of = {'': open_to_light(points, normal, blockers), 'kit:': open_to_light(kit_at['base'], kit_out, blockers)}

# ---- What a tape measure and a scale would say, so that the game can fit the figure to a player's own numbers. In metres and
# litres. `sole` is the thickness of the trainer under the foot, `hand` runs from the wrist to the middle fingertip.
triangles = np.array([(face[0][0], face[i][0], face[i + 1][0]) for face in GROUPS['body'] for i in range(1, len(face) - 1)])


def litres(recipe):
    a, b, c = (shape(**recipe)[triangles[:, i]] * scale for i in range(3))
    return round(float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6 * 1000), 3)


own = lambda *names: np.isin(plain_weight.argmax(1), [BONES.index(name) for name in names]) & (np.array([kind for kind, _, _ in order]) == 'skin')
stretched = np.linalg.norm(frame['fingersL'] - frame['wristL']) + np.linalg.norm(frame['tipsL'] - frame['fingersL']) + (-(points[own('tipsL')] - frame['tipsL']) @ turned['tipsL'][:, 1]).max()
measure = {'crown': round(float(points[own('head'), 1].max()), 5), 'sole': round(float((shape()[body, 1].min() - floor) * scale), 5), 'hand': round(float(stretched), 5),
    'litres': {name: litres(recipe) for name, recipe in people.items() if not name.startswith('face')}}

OUT.mkdir(parents=True, exist_ok=True)
blocks, table, at = [], {}, 0


def store(name, values, kind, **more):
    global at
    data = np.asarray(values).astype(kind)
    table[name] = {'at': at, 'count': int(data.size), 'type': kind, **more}
    blocks.append(data.tobytes() + b'\0' * (-data.nbytes % 4))
    at += len(blocks[-1])


STEP = 1 / 12000 # metres
store('position', np.round(points / STEP), 'int16', scale=STEP)
store('normal', np.round(normal * 127), 'int8', scale=1 / 127)
store('uv', np.round(uv * 65535), 'uint16', scale=1 / 65535)
store('bone', top, 'uint8')
store('weight', share, 'uint8', scale=1 / 255)
is_head = np.array([kind == 'skin' for kind, _, _ in order]) & (points[:, 1] > 1.75)
for name, where in (('scalp', scalp_at), ('beard', beard_at)): store(name, np.round(where(*points.T) * is_head * 255), 'uint8', scale=1 / 255)
store('index', faces, 'uint16')
store('part', [3 if sock else list(kinds).index(kind) for sock, (kind, _, _) in zip(is_sock, order)], 'uint8')
for name, move in moves.items(): store('shape:' + name, np.round(move / STEP), 'int16', scale=STEP)
store('shade', np.round(shade_of[''] * 255), 'uint8', scale=1 / 255)
top_pull = np.argsort(-kit_weight, axis=1)[:, :4]
kit_share = np.take_along_axis(kit_weight, top_pull, 1)
kit_share = np.round(kit_share / kit_share.sum(1, keepdims=True) * 255).astype(int)
kit_share[:, 0] += 255 - kit_share.sum(1)
store('under', under, 'uint8')
store('kit:position', np.round(kit_at['base'] / STEP), 'int16', scale=STEP)
store('kit:uv', np.round(kit_uv * 65535), 'uint16', scale=1 / 65535)
store('kit:bone', top_pull, 'uint8')
store('kit:weight', kit_share, 'uint8', scale=1 / 255)
store('kit:index', kit_faces, 'uint16')
store('kit:shade', np.round(shade_of['kit:'] * 255), 'uint8', scale=1 / 255)
store('kit:spot', kit_spot, 'uint8')
store('kit:net', net, 'uint16')
store('kit:room', np.clip(np.round(room * 1000), 0, 255), 'uint8', scale=.001)
for name in list(bare)[1:]: store('kit:shape:' + name, np.round((kit_at[name] - kit_at['base']) / STEP), 'int16', scale=STEP)
(OUT / 'athlete.bin').write_bytes(b''.join(blocks))
rounded = lambda values: [round(float(n), 5) for n in np.asarray(values).ravel()]
(OUT / 'athlete.json').write_text(json.dumps({'note': 'Made by scripts/build_athlete.py from MakeHuman assets released under CC0 1.0.', 'parts': [*kinds, 'sock'], 'room': ROOM, 'plain': [(PLAIN[0] + 8) / SIZE, 1 - (PLAIN[1] + 8) / SIZE],
    'palm': {end: rounded(grip[end]) for end in 'LR'}, 'measure': measure, 'net': {'nets': len(NET), 'rings': RINGS, 'round': ROUND}, 'builds': list(bare),
    'bones': [{'name': name, 'at': rounded(frame[name]), 'turn': rounded(turned[name])} for name in JOINTS], 'arrays': table}, separators=(',', ':')) + '\n')
Image.fromarray(np.uint8(np.round(mask * 255))).save(OUT / 'athlete-hair.webp', quality=90, method=6)
for name in ('dark', 'light'): finish(detail[name]).save(OUT / f'athlete-{name}.webp', quality=88, method=6)

# ---- The referees: the players' own figure in a short-sleeved shirt tucked into long trousers, with fingers that move one by one
# so that a hand can show a number. Only the shape and the folds of the library's clothes are used; the shirts are painted here.
suit = Fitted(PACK / 'clothes/male_casualsuit04', 'male_casualsuit04')
WAIST, BELT = 1.198, .032
tops = np.array(suit.fit(raw)[:, 1])
joined = list(range(len(tops)))


def piece(i):
    while joined[i] != i: i = joined[i]
    return i


for face in suit.faces:
    for corner in face[1:]: joined[piece(corner[0])] = piece(face[0][0])
piece_of = np.array([piece(i) for i in range(len(tops))])
is_shirt = piece_of == piece_of[tops.argmax()]


def tucked(raw, ground):
    """The clothes on one body, with the shirt gathered into the waistband instead of hanging over it."""
    x = (suit.fit(raw) - [0, ground, 0]) * scale
    turn_of, far = np.arctan2(x[:, 2] - .01, x[:, 0]), np.hypot(x[:, 0], x[:, 2] - .01)
    # The top edge of the trousers, which sits lower at the back than at the front.
    edge = np.where(~is_shirt & (x[:, 1] > WAIST - .09))[0]
    close = np.abs((turn_of[edge][:, None] - turn_of[edge] + np.pi) % (2 * np.pi) - np.pi) < .2
    edge = edge[x[edge, 1] > np.where(close, x[edge, 1], 0).max(1) - .008]
    edge = edge[np.argsort(turn_of[edge])]
    along = np.concatenate([turn_of[edge] - 2 * np.pi, turn_of[edge], turn_of[edge] + 2 * np.pi])
    round_at, top_at = (np.interp(turn_of, along, np.tile(values[edge], 3)) for values in (far, x[:, 1]))
    # Below the belt the shirt is inside; just above it the cloth spills out a little.
    under = np.clip((top_at + .042 - x[:, 1]) / .036, 0, 1) * is_shirt
    near = np.minimum(far, round_at - .012) * under + far * (1 - under)
    x[:, [0, 2]] = [0, .01] + (x[:, [0, 2]] - [0, .01]) * (near / np.maximum(far, 1e-6))[:, None]
    return x, is_shirt & (x[:, 1] < top_at - .004)


suit_at = {name: tucked(*posed(recipe)[:2]) for name, recipe in people.items() if not name.startswith('face')}
suit_at, hidden = {name: x for name, (x, _) in suit_at.items()}, suit_at['base'][1]
suit_corners, suit_order, suit_faces = {}, [], []
for face in suit.faces:
    if all(hidden[point] for point, _ in face): continue
    ids = [suit_corners.setdefault(tuple(corner), len(suit_corners)) for corner in face]
    suit_faces += [(ids[0], ids[i], ids[i + 1]) for i in range(1, len(ids) - 1)]
suit_order, suit_faces = np.array(list(suit_corners)), np.array(suit_faces)
suit_at = {name: x[suit_order[:, 0]] for name, x in suit_at.items()}
suit_uv, suit_shirt, worn_at = suit.uv[suit_order[:, 1]], is_shirt[suit_order[:, 0]], suit_at['base']
suit_weight = stages(suit.weight()[suit_order[:, 0]], worn_at)
_, suit_weld = np.unique(np.round(worn_at, 5), axis=0, return_inverse=True)
suit_weld = suit_weld.ravel()
suit_out = np.column_stack([np.bincount(suit_weld, outward(worn_at, suit_faces)[:, k]) for k in range(3)])[suit_weld]
suit_out /= np.maximum(1e-9, np.linalg.norm(suit_out, axis=1, keepdims=True))

# What the clothes cover is never drawn, and no referee shows a sock.
covered = np.array([kind == 'skin' and all(i in suit.hide for i in flesh.on[point]) for kind, point, _ in order]) | (is_sock & (points[:, 1] > .1))
bare_faces = faces[~covered[faces].all(1)]

# Hands. The library moves every finger by itself; the players' hands close as one, which is all a ball needs.
FINGERS = ['thumb', 'index', 'middle', 'ring', 'little']
finger_bones = [name + tip + end for end in 'LR' for name in FINGERS for tip in ('', 'Tip')]
finger_weight, all_weight = np.zeros((len(BASE), len(finger_bones))), np.zeros(len(BASE))
for name, rows in WEIGHTS.items():
    stem, _, end = name.partition('.')
    ids, amounts = np.array([int(i) for i, _ in rows], int), np.array([float(n) for _, n in rows])
    np.add.at(all_weight, ids, amounts)
    if stem.startswith('finger') and stem[6].isdigit():
        np.add.at(finger_weight[:, finger_bones.index(FINGERS[int(stem[6]) - 1] + ('' if stem.endswith('-1') else 'Tip') + end)], ids, amounts)
finger_weight /= np.maximum(all_weight, 1e-9)[:, None]
is_skin = np.array([kind == 'skin' for kind, _, _ in order])
on, share_of = flesh.on[[point if kind == 'skin' else 0 for kind, point, _ in order]], np.clip(flesh.share, 0, None)[[point if kind == 'skin' else 0 for kind, point, _ in order]]
own_fingers = np.einsum('ij,ijk->ik', share_of / share_of.sum(1, keepdims=True), finger_weight[on]) * is_skin[:, None]
hand_points = np.where(own_fingers.sum(1) > .004)[0]
hand_weight = np.column_stack([weight[hand_points], own_fingers[hand_points]])
column = JOINTS.index
for end in 'LR':
    thumb = own_fingers[hand_points][:, [finger_bones.index('thumb' + tip + end) for tip in ('', 'Tip')]].sum(1)
    hand_weight[:, column('wrist' + end)] = np.maximum(0, hand_weight[:, column('wrist' + end)] - thumb)
    hand_weight[:, [column('fingers' + end), column('tips' + end)]] = 0
hand_weight /= hand_weight.sum(1, keepdims=True)
standing = (raw - [0, floor, 0]) * scale
finger_frame = []
for end in 'LR':
    for n, name in enumerate(FINGERS, 1):
        base, middle, last = joint(standing, f'finger{n}-1.{end}'), joint(standing, f'finger{n}-2.{end}'), joint(standing, f'finger{n}-3.{end}', 'tail')
        first = second = turned['wrist' + end]
        if n > 1:
            first = first @ swing(np.array([0, -1., 0]), first.T @ (middle - base))
            second = first @ swing(np.array([0, -1., 0]), first.T @ (last - middle))
        finger_frame += [(name + end, base, first), (name + 'Tip' + end, middle, second)]


def fours(weights):
    """The four joints that pull each point most, and their shares in 255ths."""
    best = np.argsort(-weights, axis=1)[:, :4]
    part = np.take_along_axis(weights, best, 1)
    part = np.round(part / part.sum(1, keepdims=True) * 255).astype(int)
    part[:, 0] += 255 - part.sum(1)
    return best, part


# ---- Three shirts. International referees wear grey with black sleeves and sides, college ones the black and white stripes, and
# those in the North American league light grey with a number on the back. No federation's or maker's badge is drawn.
SHIRT = 1024
suit_place, suit_kind = laid(worn_at, suit_uv, suit_faces, SHIRT, np.where(suit_shirt, 1, 2))
sx, sy, sz = np.moveaxis(np.nan_to_num(suit_place), 2, 0)
wide, about = np.abs(sx), np.abs(np.arctan2(sz - .01, np.abs(sx)))
# One seam runs down from the collar to the armpit and on to the waist. Everything outside it is the darker cloth.
outside = wide > np.interp(sy, [1.16, 1.3, 1.42, 1.5, 1.70, 1.76], [.128, .138, .163, .163, .083, .07])
edges = np.sort(np.vstack([suit_weld[suit_faces[:, [0, 1]]], suit_weld[suit_faces[:, [1, 2]]], suit_weld[suit_faces[:, [2, 0]]]]), axis=1)
lone, times = np.unique(edges, axis=0, return_counts=True)
place_of = np.zeros((suit_weld.max() + 1, 3))
place_of[suit_weld] = worn_at
hems = np.concatenate([place_of[pair] for pair in [lone[times == 1]]]).reshape(-1, 2, 3)
hems = (hems[:, :1] + (hems[:, 1:] - hems[:, :1]) * np.linspace(0, 1, 9)[None, :, None]).reshape(-1, 3)
from_hem = lambda chosen: cKDTree(hems[chosen]).query(np.nan_to_num(suit_place).reshape(-1, 3))[0].reshape(SHIRT, SHIRT)
collar, cuffs = from_hem(hems[:, 1] > 1.6) < .017, from_hem((hems[:, 1] < 1.6) & (hems[:, 1] > 1.3) & (np.abs(hems[:, 0]) > .2)) < .017
folds = np.asarray(Image.open(PACK / 'clothes/male_casualsuit04/male_casualsuit04_ao.png').convert('L').resize((SHIRT, SHIRT), Image.LANCZOS), float) / 255
black, trousers = np.array([.026, .027, .03]), np.array([.021, .022, .025])
stripe = lambda at: step(-.0016, .0016, np.abs((at / .0508) % 1 - .5) * .0508 - .0127)[..., None]
grey, silver = np.array([.33, .345, .365]), np.array([.47, .485, .5])
panel = outside[..., None]
shirts = {
    'world': np.where(panel | (collar | cuffs)[..., None], black, grey),
    'college': np.where(panel | collar[..., None], black, .8 * stripe(sx) + black * (1 - stripe(sx))),
    'pro': np.where((collar | cuffs | ((about < .22) & (sy < 1.45)))[..., None], black, silver),
}
belt = (suit_kind == 2) & (sy > WAIST - BELT)
low = np.where(belt[..., None], np.array([.008, .008, .009]), trousers)
filled = suit_kind > 0


def spread(image):
    """Colour carried past the edge of every patch, so that a smaller picture never shows what lies between them."""
    image, known = image.copy(), filled.copy()
    for _ in range(10):
        total, count = np.zeros_like(image), np.zeros(known.shape)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            there = np.roll(known, (dx, dy), (0, 1))
            total += np.roll(image, (dx, dy), (0, 1)) * there[..., None]
            count += there
        new = ~known & (count > 0)
        image[new] = total[new] / count[new][:, None]
        known |= new
    return image


for name, shirt in shirts.items():
    whole = np.where((suit_kind == 1)[..., None], shirt, low) * (.35 + .65 * np.where(filled, folds, 1))[..., None]
    Image.fromarray(np.uint8(np.round(np.clip(display(spread(whole)), 0, 1) * 255))).save(OUT / f'official-{name}.webp', quality=86, method=6)
Image.open(PACK / 'clothes/male_casualsuit04/male_casualsuit04_normal.png').convert('RGB').resize((SHIRT, SHIRT), Image.LANCZOS).save(OUT / 'official-folds.webp', quality=82, method=6)
# Where a number on the back goes in the picture: its dots across and down for a metre across the back and up it.
spine = suit_shirt & (worn_at[:, 2] < -.02) & (np.abs(worn_at[:, 0]) < .1) & (np.abs(worn_at[:, 1] - 1.47) < .13)
fit_back, off_back, *_ = np.linalg.lstsq(np.column_stack([worn_at[spine][:, :2] - [0, 1.47], np.ones(spine.sum())]), np.column_stack([suit_uv[spine, 0], 1 - suit_uv[spine, 1]]), rcond=None)

suit_skin = sprinkled(points, bare_faces)
suit_shade = open_to_light(worn_at, suit_out, np.vstack([suit_skin, sprinkled(worn_at, suit_faces)]))
blocks, table, at = [], {}, 0
suit_best, suit_part = fours(suit_weight)
hand_best, hand_part = fours(hand_weight)
store('position', np.round(worn_at / STEP), 'int16', scale=STEP)
store('uv', np.round(np.clip(suit_uv, 0, 1) * 65535), 'uint16', scale=1 / 65535)
store('bone', suit_best, 'uint8')
store('weight', suit_part, 'uint8', scale=1 / 255)
store('index', suit_faces, 'uint16')
store('shade', np.round(suit_shade * 255), 'uint8', scale=1 / 255)
for name, x in suit_at.items():
    if name != 'base': store('shape:' + name, np.round((x - worn_at) / STEP), 'int16', scale=STEP)
store('bare', bare_faces, 'uint16')
store('hand:point', hand_points, 'uint16')
store('hand:bone', hand_best, 'uint8')
store('hand:weight', hand_part, 'uint8', scale=1 / 255)
rounded = lambda values: [round(float(n), 5) for n in np.asarray(values).ravel()]
(OUT / 'official.bin').write_bytes(b''.join(blocks))
(OUT / 'official.json').write_text(json.dumps({'note': 'Made by scripts/build_athlete.py from MakeHuman assets released under CC0 1.0.', 'back': rounded(fit_back),
    'bones': [{'name': name, 'at': rounded(at_), 'turn': rounded(turn_)} for name, at_, turn_ in finger_frame], 'arrays': table}, separators=(',', ':')) + '\n')

# ---- Everyone who is not playing: men and women in ordinary clothes, with few enough triangles to fill an arena.
PARENT = dict(spine='hips', chest='spine', neck='chest', head='neck', clavicle='chest', deltoid='clavicle', shoulder='clavicle', elbow='shoulder',
    wrist='elbow', fingers='wrist', tips='fingers', thigh='hips', knee='thigh', ankle='knee', toe='ankle')
# Turns in degrees from standing with the arms hanging: nod or swing (- is forward for a limb), twist, tilt. Tilt opens a limb away from the body.
POSES = {
    'sit': dict(spine=(6, 0, 0), neck=(-4, 0, 0), thigh=(-84, 0, 9), knee=(84, 0, 0), shoulder=(-26, -8, 5), elbow=(-52, 0, 0), wrist=(0, -75, 0), fingers=(-6, 0, 0)),
    'lean': dict(hips=(12, 0, 0), spine=(18, 0, 0), chest=(14, 0, 0), neck=(-16, 0, 0), head=(-14, 0, 0), thigh=(-98, 0, 13), knee=(88, 0, 0), shoulder=(-58, 0, 1), elbow=(-52, 30, 0), wrist=(0, -35, 0), fingers=(-25, 0, 0)),
    'cheer': dict(spine=(-3, 0, 0), head=(-6, 0, 0), thigh=(-2, 0, 5), knee=(3, 0, 0), clavicle=(0, 0, 18), shoulder=(-142, 0, 24), elbow=(-44, 0, 0), fingers=(-10, 0, 0)),
}
# People at work round the court: coaches, stewards, camera operators and photographers. A limb can have a turn of its own.
# A turn at the shoulder is made last and about the upright, so a twist of -60 carries an arm that was opened to the side round
# to the front. A coach folds their arms or puts their hands on their hips, and brings their palms together to applaud.
WORK = {
    'stand': dict(spine=(2, 0, 0), head=(0, 8, 0), thighL=(-2, 0, 3), thighR=(3, 8, 6), kneeR=(7, 0, 0), shoulder=(2, -10, 4), elbow=(-14, 0, 0), wrist=(0, -20, 0), fingers=(-25, 0, 0)),
    'clasp': dict(spine=(2, 0, 0), thigh=(-1, 0, 5), knee=(2, 0, 0), shoulder=(6, -78, 13), elbow=(-51, 0, 0), wrist=(0, -30, 0), fingers=(-30, 0, 0), tips=(-30, 0, 0)),
    'fold': dict(spine=(-2, 0, 0), head=(-3, 0, 0), thighL=(-2, 0, 4), thighR=(2, 6, 6), kneeR=(5, 0, 0), shoulderL=(2, -66, 20), shoulderR=(3, -69, 20), elbowL=(-98, 0, 0), elbowR=(-90, 0, 0), fingers=(-20, 0, 0), tips=(-20, 0, 0)),
    'hips': dict(spine=(3, 0, 0), head=(-4, 0, 0), thigh=(-1, 0, 7), knee=(2, 0, 0), shoulder=(36, -55, 7), elbow=(-75, 0, 0), wrist=(0, 0, -35), fingers=(-30, 0, 0), tips=(-30, 0, 0)),
    'call': dict(spine=(5, 0, 0), chest=(3, 0, 0), head=(-5, 0, 0), thigh=(-4, 0, 6), knee=(8, 0, 0), shoulder=(-14, -41, 27), elbow=(-90, 0, 0), wrist=(-35, 0, 0), fingers=(-6, 0, 0)),
    'operate': dict(spine=(6, 0, 0), chest=(4, 0, 0), head=(4, 0, 0), thighL=(-14, 0, 6), thighR=(10, 0, 6), knee=(6, 0, 0), shoulder=(-40, 14, 10), elbow=(-62, 0, 0), wrist=(0, -40, 0), fingers=(-40, 0, 0)),
    'kneel': dict(spine=(10, 0, 0), chest=(6, 0, 0), head=(-6, 0, 0), thighL=(-92, 0, 12), kneeL=(94, 0, 0), thighR=(4, 0, 8), kneeR=(96, 0, 0), ankleR=(30, 0, 0), shoulder=(-58, 20, 12), elbow=(-104, 0, 0), wrist=(0, -50, 0), fingers=(-40, 0, 0)),
}


def struck(points, frame, turned, pose, weights=skin_weight):
    """The figure with its joints turned, moved so that its hips are over the origin."""
    def bend(name):
        stem, end = (name[:-1], name[-1]) if name[-1] in 'LR' else (name, '')
        x, y, z = pose.get(name, pose.get(stem, (0, 0, 0)))
        side = -1 if end == 'R' else 1
        return Rotation.from_euler('YXZ', [y * side, x, z * side], degrees=True)
    where, moved = {}, np.zeros_like(points)
    for i, name in enumerate(BONES):
        stem, end = (name[:-1], name[-1]) if name[-1] in 'LR' else (name, '')
        above = PARENT.get(stem)
        above = above and (above if above in BONES else above + end)
        turn = bend(name)
        if stem == 'deltoid': turn = Slerp([0, 1], Rotation.concatenate([Rotation.from_matrix(turned[name]), bend('shoulder' + end)]))(.5)
        if above:
            spin, at = where[above]
            where[name] = spin @ turn.as_matrix(), at + spin @ turned[above].T @ (frame[name] - frame[above])
        else: where[name] = turn.as_matrix(), np.zeros(3)
        spin, at = where[name]
        moved += weights[:, i:i + 1] * ((points - frame[name]) @ (spin @ turned[name].T).T + at)
    return moved


def facing_out(points, faces):
    across, out = np.cross(points[faces[:, 1]] - points[faces[:, 0]], points[faces[:, 2]] - points[faces[:, 0]]), np.zeros_like(points)
    for i in range(3): np.add.at(out, faces[:, i], across)
    return out / np.maximum(1e-12, np.linalg.norm(out, axis=1, keepdims=True))


BODY = np.array([[ids[0], ids[i], ids[i + 1]] for face in GROUPS['body'] if not all(corner[0] in inside for corner in face) for ids in [[corner[0] for corner in face]] for i in (1, 2) if i + 1 < len(ids)])
LINKS = np.unique(np.sort(np.vstack([BODY[:, [0, 1]], BODY[:, [1, 2]], BODY[:, [2, 0]]]), axis=1), axis=0)
LINKS = np.vstack([LINKS, LINKS[:, ::-1]])
CLOTH = ['shirt', 'skin', 'trousers', 'hair', 'dark', 'sleeve'] # A sleeve is cloth on some people and bare skin on others.


def eyelids():
    """The library's eyes are balls behind open lids. From the stands a dark patch across each opening is enough."""
    edges, after = {}, {}
    for face in BODY:
        for one, two in zip(face, np.roll(face, -1)): edges[(one, two)] = 1
    for one, two in edges:
        if (two, one) not in edges: after[two] = one
    patches = []
    while after:
        loop = [next(iter(after))]
        while loop[-1] in after: loop.append(after.pop(loop[-1]))
        middle = standard[loop].mean(0)
        if standard[body, 1].max() - .25 / scale < middle[1] and len(loop) < 60: patches += [(loop[0], loop[i], loop[i + 1]) for i in range(1, len(loop) - 2)]
    return np.array(patches)


EYES = eyelids()


def spectator(recipe, height, long_hair, size, moods=POSES):
    first = next(iter(moods))
    raw = shape(**recipe)
    ground = raw[body, 1].min()
    points = (raw - [0, ground, 0]) * scale
    frame = joints(points)
    turned = hanging(frame)
    stem = np.array([name[:-1] if name[-1] in 'LR' else name for name in np.array(BONES)[skin_weight.argmax(1)]])
    limb = lambda *names: np.isin(stem, names)
    # Cloth hides the body's detail, and nobody can count toes from the other side of a court.
    ease = np.select([limb('ankle', 'toe'), limb('head'), limb('fingers', 'tips', 'wrist')], [.75, .06, .15], .6)[:, None]
    count = np.maximum(1, np.bincount(LINKS[:, 0], minlength=len(points)))[:, None]
    solid = points.copy()
    for _ in range(30):
        around = np.zeros_like(solid)
        np.add.at(around, LINKS[:, 0], solid[LINKS[:, 1]])
        solid += np.where(np.bincount(LINKS[:, 0], minlength=len(points))[:, None] > 0, ease * (around / count - solid), 0)
    out = facing_out(solid, BODY)
    middle = points[BODY].mean(1)
    x, y, z = middle.T
    # How far down the forearm, and down the shin, each triangle lies: 0 at the elbow or knee, 1 at the wrist or ankle.
    def along(a, b):
        found = np.zeros(len(BODY))
        for end, side in (('L', x > 0), ('R', x <= 0)):
            line = frame[b + end] - frame[a + end]
            found[side] = ((middle[side] - frame[a + end]) @ line) / (line @ line)
        return found
    arm, leg = np.isin(stem[BODY], ['deltoid', 'shoulder', 'elbow', 'wrist', 'fingers', 'tips']).all(1), np.isin(stem[BODY], ['thigh', 'knee', 'ankle', 'toe']).all(1)
    fore, shin = np.where(arm, along('elbow', 'wrist'), -9), np.where(leg, along('knee', 'ankle'), -9)
    collar = y - (frame['neck'][1] - .002 - .32 * (z - frame['neck'][2]))
    level = y - frame['head'][1] + HEAD
    grown, deep = scalp_at(x, level, z), hairline(x, level, z)
    belt = frame['hips'][1]
    # Every layer runs a little way under the one above it, so there is never a gap at an edge. Someone sitting hides their own belt.
    tuck = 0 if 'sit' in moods else .05
    layers = [('skin', ~arm & (collar > -.035) & (deep < .075), 0, 88), ('hair', ~arm & (collar > .06) & (grown > .3), .034 if long_hair else .02, 52),
        ('shirt', ~leg & (collar < .01) & (y > belt - .035 - tuck) & (fore < -.12), .023, 112), ('sleeve', (fore > -.3) & (fore < 1), .011, 40), ('skin', fore > .9, .003, 48),
        ('trousers', ~arm & (y < belt + .03 + tuck) & (shin < 1.02), .016, 76)]
    result, cloth, triangles = {name: [[], []] for name in moods}, [], []
    seen = {name: struck(solid, frame, turned, pose) for name, pose in moods.items()}
    def add(poses, kind, faces):
        triangles.append(faces + sum(map(len, cloth)))
        cloth.append(np.full(len(poses[first]), CLOTH.index(kind)))
        for name, spots in poses.items():
            result[name][0].append(spots)
            result[name][1].append(facing_out(spots, faces))
    clothes = [(kind, solid + out * thick, skin_weight, BODY[chosen], budget) for kind, chosen, thick, budget in layers]
    clothes.append(('dark', (shoes.fit(raw) - [0, ground, 0]) * scale, shoes.weight(), np.array([(face[0][0], face[i][0], face[i + 1][0]) for face in shoes.faces for i in range(1, len(face) - 1)]), 40))
    for kind, whole, weights, faces, budget in clothes:
        used, faces = np.unique(faces, return_inverse=True)
        faces = faces.reshape(-1, 3)
        worn = {name: struck(whole, frame, turned, pose, weights)[used] for name, pose in moods.items()}
        # Fewer triangles, worked out in the first pose. Each point left stands for one real point, so it is right in every pose.
        spots = worn[first].astype(np.float32)
        _, _, folds = fast_simplification.simplify(spots, faces.astype(np.int32), target_count=int(budget * size), agg=4 if size > .5 else 9, return_collapses=True)
        near, few, onto = fast_simplification.replay_simplification(spots, faces.astype(np.int32), folds)
        stands = np.array([(lambda all_of: all_of[np.linalg.norm(spots[all_of] - near[i], axis=1).argmin()])(np.where(onto == i)[0]) for i in range(len(near))])
        few = few[(few[:, 0] != few[:, 1]) & (few[:, 1] != few[:, 2]) & (few[:, 2] != few[:, 0])]
        add({name: one[stands] for name, one in worn.items()}, kind, few)
    lids, faces = np.unique(EYES, return_inverse=True)
    # Nobody can see an eye from the far rows, and hair needs fewer folds.
    if size > .5: add({name: struck(solid + out * .002, frame, turned, pose)[lids] for name, pose in moods.items()}, 'dark', faces.reshape(-1, 3))
    if long_hair:
        # A curtain of hair from the crown to the shoulders, seen from both sides.
        turns, fall = np.linspace(-1.95, 1.95, 9 if size > .5 else 5), [(1.985, .055, .07), (1.93, .098, .118), (1.85, .1, .112), (1.76, .094, .1), (1.70, .07, .088)][::1 if size > .5 else 2]
        wide = len(turns)
        sheet = np.array([[-np.sin(a) * rx, h + frame['head'][1] - HEAD, .035 - np.cos(a) * rz] for h, rx, rz in fall for a in turns])
        grid = np.array([[r * wide + c, r * wide + c + wide, r * wide + c + 1, r * wide + c + 1, r * wide + c + wide, r * wide + c + wide + 1] for r in range(len(fall) - 1) for c in range(wide - 1)]).reshape(-1, 3)
        hung = {}
        for name in moods:
            # Carried by the head: find how the head moved from points that belong to it alone.
            still = np.where(skin_weight[:, BONES.index('head')] > .999)[0]
            a, b = solid[still].mean(0), seen[name][still].mean(0)
            spin, _ = Rotation.align_vectors(seen[name][still] - b, solid[still] - a)
            hung[name] = (sheet - a) @ spin.as_matrix().T + b
        for way in (grid, grid[:, ::-1]): add(hung, 'hair', way)
    cloth, triangles = np.concatenate(cloth), np.vstack(triangles)
    result = {name: [np.vstack(part) for part in parts] for name, parts in result.items()}
    # Soft shadow where the body closes in on itself: under the chin, between the arms and the chest, below the lap.
    everyone, shade = seen[first][np.unique(BODY)][::3], []
    for spot, way in zip(*result[first]):
        line = everyone - spot - way * .012
        far = np.linalg.norm(line, axis=1)
        shade.append((np.clip(line @ way / np.maximum(far, 1e-6), 0, 1) * np.exp(-far / .11) * (far > .01)).sum())
    shade = 1 - .62 * np.clip(np.array(shade) / 60, 0, 1)
    for name, (spots, ways) in result.items(): result[name] = [(spots - [0, spots[:, 1].min(), 0]) * height / points[body, 1].max(), ways]
    return result, cloth, shade, triangles


HEAD = frame['head'][1]
CROWD = {'man': (dict(muscle=.5, weight=.55, people=(.4, .5, .1)), 1.77, False), 'big': (dict(muscle=.5, weight=.95, people=(.5, .4, .1)), 1.8, False),
    'woman': (dict(sex='female', muscle=.45, weight=.5, people=(.4, .4, .2)), 1.66, True), 'girl': (dict(sex='female', muscle=.5, weight=.4, people=(.5, .2, .3)), 1.63, False)}
blocks, table, at, figures = [], {}, 0, {}
for name, (recipe, height, long_hair) in CROWD.items():
    for level, size, moods in (('deep', .3, POSES), ('far', 1, POSES), ('near', 3.4, POSES), ('work', 3.4, WORK)):
        poses, cloth, shade, triangles = spectator(recipe, height, long_hair, size, moods)
        key = f'{name}:{level}'
        figures[key] = len(triangles)
        for pose, (spots, ways) in poses.items():
            store(f'{key}:{pose}', np.round(spots / STEP), 'int16', scale=STEP)
            store(f'{key}:{pose}:normal', np.round(ways * 127), 'int8', scale=1 / 127)
        store(f'{key}:cloth', np.column_stack([cloth * 40, np.round(shade * 255)]), 'uint8')
        store(f'{key}:index', triangles, 'uint16')
(OUT / 'crowd.bin').write_bytes(b''.join(blocks))
(OUT / 'crowd.json').write_text(json.dumps({'note': 'Made by scripts/build_athlete.py from MakeHuman assets released under CC0 1.0.', 'people': list(CROWD), 'cloth': CLOTH, 'arrays': table}, separators=(',', ':')) + '\n')
print(f'{len(points)} points, {len(faces)} triangles.', figures, *(f'{file.name}: {file.stat().st_size:,} bytes.' for file in sorted(OUT.iterdir())), sep='\n')
