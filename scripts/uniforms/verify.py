"""Check identity, transparency, cropping, encodings and contrast on actual shipped files."""
import csv
import json
import sys
from hashlib import sha256
from pathlib import Path
from PIL import Image, ImageChops
from pixels import garment_contrast, front_lights

root = Path(sys.argv[1]) if len(sys.argv)>1 else Path('.')
public = root/'public'
kits = public/'assets/kits'
manifest = json.loads((kits/'manifest.json').read_text())
assert json.loads((root/'src/data/uniformLight.json').read_text()) == front_lights(public, manifest['clubs'])
seen = set()
digests = set()
masks = {}
for view in ('front','back'):
    with Image.open(Path('public/assets/kit-materials')/(view+'.png')) as material:
        assert material.size == (280,640)
        a = material.getchannel('A')
        assert a.crop((0,0,280,345)).getbbox() and a.crop((0,350,280,640)).getbbox()
        assert a.crop((0,343,280,347)).getextrema()[1] < 24
        for size in ((280,640),(70,160)):
            masks[view,size] = a.resize(size,Image.Resampling.LANCZOS)
for team in manifest['clubs'].values():
    for design in team['designs'].values():
        for key, filename in design['files'].items():
            assert filename not in seen, filename
            seen.add(filename)
            file = public/filename
            digest = sha256(file.read_bytes()).hexdigest()
            assert design['sha256'][key] == digest and digest not in digests, filename
            digests.add(digest)
            with Image.open(file) as im:
                size=(70,160) if key.endswith('Thumb') else (280,640)
                assert im.format=='WEBP' and im.mode=='RGBA' and im.size==size, filename
                alpha=im.getchannel('A')
                mask=masks['back' if key.startswith('back') else 'front',size]
                difference=ImageChops.difference(alpha,mask)
                # Rasterising the transparent fringe may discard faint one-pixel specks.
                assert sum(difference.histogram()[36:]) <= .001 * size[0] * size[1], filename
                x,y,r,b=alpha.point(lambda v:255 if v>64 else 0).getbbox()
                assert x>=1 and y>=1 and r<size[0] and b<size[1],filename
    for view in ('front','back'):
        ratio=garment_contrast(public,team['designs'],view)
        assert round(ratio,3)==team['studioContrast'][view] and ratio>=3, (team['name'],view,ratio)
assert seen=={str(p.relative_to(public)) for p in kits.glob('*/*.webp')}
with open(root/'docs/uniforms/inventory.csv') as stream:
    inventory=list(csv.DictReader(stream))
assert {row['design_id'] for row in inventory}=={d['id'] for t in manifest['clubs'].values() for d in t['designs'].values()}
assert len(inventory)*4==len(seen)
print(f"Verified {len(manifest['clubs'])} club identities, {len(inventory)} designs and {len(seen)} transparent WebPs.")
