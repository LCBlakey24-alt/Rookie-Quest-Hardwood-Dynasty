"""Build each plate's third eye, nose and lower-face donor as a separate -features2 atlas.

portrait_studio.py pairs every base with its two nearest donors per feature and
writes them into {key}-features.webp. This script widens the pool for newly
generated faces without touching that file or the bases, so every face saved in
an existing career keeps its exact pixels: the extra variants live in
{key}-features2.webp (one patch per feature, stacked eyes / nose / lower face),
plus a compact copy. Donors reuse the established rotation - the third-nearest
cast member for eyes (nearest[2]), the nearest for the nose (nearest[0], which
-features never uses for noses) and the third-best beard match for the lower
face - so no plate donates the same feature twice.

Run from any directory with Pillow, NumPy and SciPy, after portrait_studio.py
and before portrait_eye_retouch.py. The shipped game only reads the WebPs.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

root = Path(__file__).resolve().parents[1]
# --world extends the cast using the existing full-resolution club media-day cutouts.
world = "--world" in sys.argv
art = root / "public/art/portraits" / ("world" if world else "reserve")
source = art.parent if world else art
geometry_file = root / "src/data" / ("worldStudioGeometry.json" if world else "studioGeometry.json")
small = art / "compact"
landmarks = json.loads((root / "scripts" / ("world-portrait-landmarks.json" if world else "portrait-landmarks.json")).read_text())
geometry = json.loads(geometry_file.read_text())
heads = {key: np.asarray(Image.open(source / f"{key}.webp").convert("RGBA")) for key in landmarks}
keys = sorted(heads)


def eye_middle(p):
    return np.mean([p["leftEye"], p["rightEye"]], axis=0), float(np.linalg.norm(np.subtract(p["rightEye"], p["leftEye"])))


def cheek_colour(key):
    p = landmarks[key]
    middle, distance = eye_middle(p)
    y = round(middle[1] + .62 * distance)
    samples = []
    for x, _ in (p["leftEye"], p["rightEye"]):
        radius = max(2, round(.08 * distance))
        patch = heads[key][y - radius:y + radius + 1, round(x) - radius:round(x) + radius + 1, :3]
        samples.append(np.median(patch, axis=(0, 1)))
    return np.mean(samples, axis=0)


def lower_face_tones(key):
    p = landmarks[key]
    image = heads[key]
    _, distance = eye_middle(p)
    mx, my = p["mouth"]
    cx, cy = p["chin"]
    cheek_luma = np.dot(colours[key], [.2126, .7152, .0722])
    result = []
    for dx, depth in [(-.49, .45), (.49, .45), (0, .69), (0, -.20)]:
        x = round(mx + (cx - mx) * depth + dx * distance)
        y = round(my + (cy - my) * depth)
        radius = max(2, round(.045 * distance))
        patch = image[y - radius:y + radius + 1, x - radius:x + radius + 1, :3]
        median_rgb = np.median(patch, axis=(0, 1))
        result.append(np.dot(median_rgb, [.2126, .7152, .0722]) / max(cheek_luma, 1))
    return np.array(result)


def ellipse(x, y, cx, cy, rx, ry):
    radius = np.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)
    blendv = np.clip((1 - radius) / .36, 0, 1)
    return blendv ** 2 * (3 - 2 * blendv)


def registration_points(key, lower_face):
    p = landmarks[key]
    if lower_face:
        mouth = np.array(p["mouth"])
        horizontal = np.subtract(p["rightEye"], p["leftEye"])
        return np.array([mouth, mouth + horizontal, p["chin"]])
    return np.array([p["leftEye"], p["rightEye"], p["nose"]])


def registered_features(base, donor, mask, box, lower_face=False):
    source = heads[donor].astype(float)
    target = heads[base]
    a = registration_points(base, lower_face)
    b = registration_points(donor, lower_face)
    matrix = np.linalg.solve(np.column_stack([a, np.ones(3)]), b)
    x0, y0, w, h = box
    pad = int(eye_middle(landmarks[base])[1] * .52)
    lx, ty = max(0, x0 - pad), max(0, y0 - pad)
    rx, by = min(target.shape[1], x0 + w + pad), min(target.shape[0], y0 + h + pad)
    yy, xx = np.mgrid[ty:by, lx:rx]
    coords = np.stack([xx, yy, np.ones_like(xx)], axis=-1) @ matrix
    channels = [map_coordinates(source[:, :, i], [coords[:, :, 1], coords[:, :, 0]], order=1, mode="nearest") for i in range(4)]
    rgb = np.stack(channels[:3], axis=-1)
    sigma = eye_middle(landmarks[base])[1] * .22
    local_shift = gaussian_filter(target[ty:by, lx:rx, :3].astype(float) - rgb, (sigma, sigma, 0))
    rgb = np.clip(rgb + local_shift, 0, 255)
    alpha = np.minimum(channels[3], target[ty:by, lx:rx, 3]) * mask[ty:by, lx:rx]
    patch = np.dstack([rgb, alpha])[y0 - ty:y0 - ty + h, x0 - lx:x0 - lx + w]
    return Image.fromarray(np.uint8(np.round(patch)), "RGBA")


colours = {k: cheek_colour(k) for k in keys}
beard_tones = {k: lower_face_tones(k) for k in keys}

if __name__ == "__main__":
    for index, key in enumerate(keys):
        image, p = heads[key], landmarks[key]
        g = geometry[index]
        height, width = image.shape[:2]
        middle, distance = eye_middle(p)
        yy, xx = np.mgrid[:height, :width]
        eyes = np.maximum(*[ellipse(xx, yy, x, y - .075 * distance, .44 * distance, .29 * distance)
                            for x, y in (p["leftEye"], p["rightEye"])])
        nx, ny = p["nose"]
        nose = ellipse(xx, yy, nx, ny - .13 * distance, .34 * distance, .375 * distance)
        mx, my = p["mouth"]
        cx, cy = p["chin"]
        lips = ellipse(xx, yy, mx, my, .73 * distance, .245 * distance)
        chin = ellipse(xx, yy, mx + .5 * (cx - mx), my + .46 * (cy - my), .50 * distance, .45 * (cy - my))
        mouth = np.maximum(lips, chin)
        eyes_box, nose_box, mouth_box = g["eyes"], g["nose"], g["mouth"]
        nearest = sorted((k for k in keys if k != key), key=lambda k: np.linalg.norm(colours[k] - colours[key]))
        lower_donors = sorted(nearest, key=lambda k: np.linalg.norm(colours[k] - colours[key]) / 128
                              + 2 * np.linalg.norm(beard_tones[k] - beard_tones[key]))
        atlas = Image.new("RGBA", (max(eyes_box[2], nose_box[2], mouth_box[2]), eyes_box[3] + nose_box[3] + mouth_box[3]))
        atlas.paste(registered_features(key, nearest[2], eyes, eyes_box), (0, 0))
        atlas.paste(registered_features(key, nearest[0], nose, nose_box), (0, eyes_box[3]))
        atlas.paste(registered_features(key, lower_donors[2], mouth, mouth_box, lower_face=True), (0, eyes_box[3] + nose_box[3]))
        scale = 144 / height
        atlas.save(art / f"{key}-features2.webp", format="WEBP", quality=95, method=6)
        thumb = atlas.resize((round(atlas.width * scale), round(atlas.height * scale)), Image.Resampling.LANCZOS)
        thumb.save(small / f"{key}-features2.webp", quality=89, method=6)
        print(key, "eyes<-" + nearest[2], "nose<-" + nearest[0], "mouth<-" + lower_donors[2])
