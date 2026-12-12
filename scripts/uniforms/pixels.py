"""Measure the apparent shirt colour on the published 70 × 160 previews."""
from statistics import median
from PIL import Image

_lut = tuple(v / 255 / 12.92 if v / 255 <= .04045 else ((v / 255 + .055) / 1.055) ** 2.4 for v in range(256))

def chest_luminance(file):
    with Image.open(file) as shirt:
        chest = shirt.crop((13, 25, 57, 76))
        return median(.2126 * _lut[r] + .7152 * _lut[g] + .0722 * _lut[b]
                      for r, g, b, a in chest.convert('RGBA').getdata() if a > 128)

def garment_contrast(root, designs, view):
    lamps = sorted(chest_luminance(root / designs[s]['files'][view + 'Thumb']) for s in ('home','away'))
    return (lamps[1]+.05)/(lamps[0]+.05)
