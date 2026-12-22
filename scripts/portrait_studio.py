"""Build the offline studio's registered eye, nose and lower-face patches from the original heads.

Run from any directory with Pillow, NumPy and SciPy after updating the landmarks.
This is an art preparation step. The shipped game only reads WebPs and geometry.
Then run portrait_eye_retouch.py to clear a donor lock from two eye patches.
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
small.mkdir(parents=True, exist_ok=True)
landmarks = json.loads((root / "scripts" / ("world-portrait-landmarks.json" if world else "portrait-landmarks.json")).read_text())
heads = {key: np.asarray(Image.open(source / f"{key}.webp").convert("RGBA")) for key in landmarks}


def geometry(points):
    left, right = np.array(points["leftEye"]), np.array(points["rightEye"])
    return (left + right) / 2, np.linalg.norm(right - left)


def cheek_colour(key):
    image = heads[key]
    p = landmarks[key]
    mid, distance = geometry(p)
    y = round(mid[1] * .43 + p["nose"][1] * .57)
    samples = []
    for side in (-1, 1):
        x = round(mid[0] + side * .47 * distance)
        samples.append(image[y-4:y+5, x-4:x+5, :3].reshape(-1, 3))
    return np.median(np.vstack(samples), axis=0)


def neck_colours(image):
    height, width = image.shape[:2]
    throat = image[round(.87*height):round(.96*height), round(.22*width):round(.78*width)]
    pixels = throat[throat[:, :, 3] >= 248, :3]
    if not len(pixels):
        raise ValueError("The headshot needs an opaque throat above the collar")
    by_light = pixels[np.argsort(pixels @ [.2126, .7152, .0722])]
    count = len(by_light)
    # Sample narrow bands around each quartile to retain the actual chroma
    # of the lighting on the neck without relying on individual skin pores.
    light = np.median(by_light[int(.70*count):int(.80*count)+1], axis=0)
    shade = np.median(by_light[int(.20*count):int(.30*count)+1], axis=0)
    return light, shade


def ellipse(x, y, cx, cy, rx, ry):
    radius = np.sqrt(((x-cx)/rx)**2 + ((y-cy)/ry)**2)
    blend = np.clip((1-radius)/.36, 0, 1)
    return blend**2 * (3-2*blend)


def crop_box(mask):
    ys, xs = np.where(mask > .002)
    return [int(xs.min()), int(ys.min()), int(xs.max()-xs.min()+1), int(ys.max()-ys.min()+1)]


def lower_face_tones(key):
    # Beard coverage either side of the lips and on the chin. Compare it to
    # each person's cheek light so dark complexions and dark beards stay distinct.
    p = landmarks[key]
    image = heads[key]
    _, distance = geometry(p)
    mx, my = p["mouth"]
    cx, cy = p["chin"]
    cheek_luma = np.dot(colours[key], [.2126, .7152, .0722])
    result = []
    for dx, depth in [(-.49, .45), (.49, .45), (0, .69), (0, -.20)]:
        x = round(mx + (cx-mx)*depth + dx*distance)
        y = round(my + (cy-my)*depth)
        radius = max(2, round(.045*distance))
        patch = image[y-radius:y+radius+1, x-radius:x+radius+1, :3]
        median_rgb = np.median(patch, axis=(0, 1))
        result.append(np.dot(median_rgb, [.2126, .7152, .0722])/max(cheek_luma, 1))
    return np.array(result)


def registration_points(key, lower_face):
    p = landmarks[key]
    if lower_face:
        # Anchor both the closed lip line and the chin. Eye spacing and tilt
        # set the horizontal axis without extrapolating the nose down the face.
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
    # Include enough surrounding skin to estimate local colour and studio light.
    pad = int(geometry(landmarks[base])[1] * .52)
    lx, ty = max(0, x0-pad), max(0, y0-pad)
    rx, by = min(target.shape[1],x0+w+pad), min(target.shape[0],y0+h+pad)
    yy, xx = np.mgrid[ty:by, lx:rx]
    coords = np.stack([xx, yy, np.ones_like(xx)], axis=-1) @ matrix
    channels = [map_coordinates(source[:,:,i], [coords[:,:,1],coords[:,:,0]], order=1, mode="nearest") for i in range(4)]
    rgb = np.stack(channels[:3], axis=-1)
    sigma = geometry(landmarks[base])[1] * .22
    local_shift = gaussian_filter(target[ty:by,lx:rx,:3].astype(float)-rgb, (sigma,sigma,0))
    rgb = np.clip(rgb + local_shift, 0, 255)
    alpha = np.minimum(channels[3], target[ty:by,lx:rx,3]) * mask[ty:by,lx:rx]
    patch = np.dstack([rgb,alpha])[y0-ty:y0-ty+h,x0-lx:x0-lx+w]
    return Image.fromarray(np.uint8(np.round(patch)), "RGBA")


def webp(image, name, compact_scale, quality):
    image.save(art / name, format="WEBP", quality=quality, method=6)
    w, h = image.size
    thumb = image.resize((round(w*compact_scale), round(h*compact_scale)), Image.Resampling.LANCZOS)
    thumb.save(small / name, format="WEBP", quality=89, method=6)


colours = {k:cheek_colour(k) for k in heads}
beard_tones = {k:lower_face_tones(k) for k in heads}
result = []
for key in sorted(heads):
    image, p = heads[key], landmarks[key]
    height, width = image.shape[:2]
    middle, distance = geometry(p)
    yy, xx = np.mgrid[:height,:width]
    eyes = np.maximum(*[ellipse(xx, yy, x, y-.075*distance, .44*distance, .29*distance)
                        for x,y in (p["leftEye"],p["rightEye"])])
    nx, ny = p["nose"]
    nose = ellipse(xx, yy, nx, ny-.13*distance, .34*distance, .375*distance)
    mx, my = p["mouth"]
    cx, cy = p["chin"]
    # Cover the whole lip contour before feathering into the skin. Extend into
    # the centre of the chin, stopping above the jaw, neckline and beard outline.
    lips = ellipse(xx, yy, mx, my, .73*distance, .245*distance)
    chin = ellipse(xx, yy, mx+.5*(cx-mx), my+.46*(cy-my), .50*distance, .45*(cy-my))
    mouth = np.maximum(lips, chin)
    eyes_box, nose_box, mouth_box = crop_box(eyes), crop_box(nose), crop_box(mouth)
    height_e, height_n, height_m = eyes_box[3], nose_box[3], mouth_box[3]
    atlas = Image.new("RGBA", (max(eyes_box[2],nose_box[2],mouth_box[2]), 2*(height_e+height_n+height_m)))
    nearest = sorted((k for k in heads if k != key), key=lambda k: np.linalg.norm(colours[k]-colours[key]))
    lower_donors = sorted(nearest, key=lambda k: np.linalg.norm(colours[k]-colours[key])/128
                          + 2*np.linalg.norm(beard_tones[k]-beard_tones[key]))
    for i in range(2):
        atlas.paste(registered_features(key,nearest[i],eyes,eyes_box), (0,i*height_e))
        atlas.paste(registered_features(key,nearest[2-i],nose,nose_box), (0,2*height_e+i*height_n))
        lower = registered_features(key,lower_donors[i],mouth,mouth_box,lower_face=True)
        atlas.paste(lower, (0,2*(height_e+height_n)+i*height_m))
    scale = 144/height
    webp(atlas, f"{key}-features.webp", scale, 95)
    photo = Image.fromarray(image, "RGBA")
    if not world:
        photo.resize((round(width*scale),144),Image.Resampling.LANCZOS).save(small/f"{key}.webp",quality=89,method=6)
    def hex_colour(rgb):
        return "#" + "".join(f"{int(v):02x}" for v in rgb)
    light, shade = neck_colours(image)
    # Register the neckline below the jaw, clear of the feathered bottom of each cutout.
    neck = np.flatnonzero(image[p["chin"][1] + 20, :, 3] > 168)
    result.append(dict(width=width,height=height,eyeX=round(middle[0]),eyeY=round(middle[1]),eyeDistance=round(distance),
                       noseY=ny,mouthY=p["mouth"][1],chinY=p["chin"][1],eyes=eyes_box,nose=nose_box,mouth=mouth_box,
                       skin=hex_colour(light),shade=hex_colour(shade), **({"file":key} if world else {}),neck=[int(neck[0]),int(neck[-1])+1]))
geometry_file.write_text("[\n"+",\n".join("  "+json.dumps(r,separators=(",",":")) for r in result)+"\n]\n")
