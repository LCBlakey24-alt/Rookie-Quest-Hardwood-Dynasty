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

def front_lights(root, clubs):
    return {club_id: [round(chest_luminance(root / club['designs'][side]['files']['frontThumb']), 9)
                      for side in ('home', 'away', 'third')]
            for club_id, club in clubs.items()}

if __name__ == '__main__':
    import json
    import sys
    from pathlib import Path
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('.')
    manifest = json.loads((root / 'public/assets/kits/manifest.json').read_text())
    lamps = front_lights(root / 'public', manifest['clubs'])
    (root / 'src/data/uniformLight.json').write_text(json.dumps(lamps, separators=(',', ':')) + '\n')
