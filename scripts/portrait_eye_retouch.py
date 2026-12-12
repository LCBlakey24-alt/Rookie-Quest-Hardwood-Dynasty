"""Remove stray donor locks from studio eye patches.

Plate 21's locks fall over its brow. Where it donates eyes (variant 1 of plates
01 and 12 in the two-variant atlases, and the third-donor patches of 05 and 12
in the -features2 atlases), a curl rides along the outer corner of the
image-left eye and reaches the upper lid. Fade the patch to transparent over
just those dark, opaque pixels so the base photograph's own skin and brow show
through. Nothing is painted in. Run after portrait_studio.py and
portrait_studio_extra.py; it does nothing once applied. Saves losslessly, so
every other feature keeps its exact pixels.
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

root = Path(__file__).resolve().parents[1]
art = root / "public/art/portraits/reserve"
geometry = json.loads((root / "src/data/studioGeometry.json").read_text())
# The VP8X container records the alpha channel, as the asset test expects.
EXIF = b"Exif\x00\x00MM\x00*\x00\x00\x00\x08\x00\x00"


def curl(image, g):
    """Mask of dark, opaque pixels above the outer image-left eye corner of variant 1."""
    pixels = np.asarray(image).astype(float)
    atlas_w = max(g["eyes"][2], g["nose"][2], g["mouth"][2])
    atlas_h = 2 * (g["eyes"][3] + g["nose"][3] + g["mouth"][3])
    w = g["eyes"][2] * image.width / atlas_w
    h = g["eyes"][3] * image.height / atlas_h
    luma = pixels[..., :3] @ [.299, .587, .114]
    skin = np.median(luma[int(h * .35):int(h * .5), int(w * .2):int(w * .35)])
    mask = np.zeros(luma.shape, bool)
    zone = (slice(0, int(h * .6)), slice(0, int(w * .2)))
    mask[zone] = (luma[zone] < skin * .62) & (pixels[zone][..., 3] > 40)
    return mask


def curl2(image, g):
    """Mask of dark, opaque pixels beside the image-left eye of a -features2 patch."""
    pixels = np.asarray(image).astype(float)
    atlas_h = g["eyes"][3] + g["nose"][3] + g["mouth"][3]
    w = image.width
    h = g["eyes"][3] * image.height / atlas_h
    luma = pixels[..., :3] @ [.299, .587, .114]
    skin = np.median(luma[int(h * .35):int(h * .5), int(w * .2):int(w * .35)])
    mask = np.zeros(luma.shape, bool)
    zone = (slice(0, int(h * .85)), slice(0, int(w * .18)))
    mask[zone] = (luma[zone] < skin * .62) & (pixels[zone][..., 3] > 40)
    return mask


def retouch(path, g, compact, find=curl):
    image = Image.open(path).convert("RGBA")
    found = find(image, g)
    if not found.any():
        return 0
    soft = Image.fromarray(np.uint8(found * 255)).filter(ImageFilter.MaxFilter(5 if compact else 9))
    soft = soft.filter(ImageFilter.GaussianBlur(1 if compact else 3))
    pixels = np.asarray(image).astype(float)
    pixels[..., 3] *= 1 - np.asarray(soft).astype(float) / 255
    Image.fromarray(np.uint8(np.round(pixels)), "RGBA").save(path, lossless=True, exact=True, method=6, exif=EXIF)
    return int(found.sum())


if __name__ == "__main__":
    for key in ("01", "12"):
        g = geometry[int(key) - 1]
        for compact in (False, True):
            path = art / ("compact" if compact else "") / f"{key}-features.webp"
            print(path.relative_to(root), "retouched" if retouch(path, g, compact) else "already clean")
    for key in ("05", "12"):
        g = geometry[int(key) - 1]
        for compact in (False, True):
            path = art / ("compact" if compact else "") / f"{key}-features2.webp"
            print(path.relative_to(root), "retouched" if retouch(path, g, compact, curl2) else "already clean")
