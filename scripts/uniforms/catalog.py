"""Encode transparent previews, then typeset the review sheets and inventory."""
from hashlib import sha256
from pixels import garment_contrast
import csv
import json
import sys
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

out, raw = map(Path, sys.argv[1:])
kits = out / 'public/assets/kits'
report = out / 'docs/uniforms'
document = json.loads((kits / 'manifest.json').read_text())
size = document['width'], document['height']
font_dir = Path('public/club-fonts')
def encode(file):
    target = kits / file.parent.name / file.stem
    target.parent.mkdir(exist_ok=True)
    image = Image.frombytes('RGBA', size, file.read_bytes())
    image.save(target, quality=83, method=3)
    image.resize((70, 160), Image.Resampling.LANCZOS).save(target.with_stem(target.stem+'-thumb'), quality=82, method=3)

def font(size):
    # Ship with the project, so the sheets do not depend on host fonts.
    return ImageFont.truetype(str(font_dir / 'bristol-kit/Fulbo-Argenta.otf'),size)

if __name__ == '__main__':
    with ProcessPoolExecutor(max_workers=4) as workers:
        list(workers.map(encode, sorted(raw.glob('*/*.rgba')), chunksize=8))
    (report / 'contact-sheets').mkdir(exist_ok=True, parents=True)
    leagues = defaultdict(list)
    for team in document['clubs'].values():
        team['studioContrast'] = {view: round(garment_contrast(out/'public',team['designs'],view), 3)
                                  for view in ('front','back')}
        for design in team['designs'].values():
            design['sha256'] = {key:sha256((out/'public'/filename).read_bytes()).hexdigest()
                                for key,filename in design['files'].items()}
    (kits/'manifest.json').write_text(json.dumps(document, ensure_ascii=False, indent=2)+'\n')
    with (report / 'inventory.csv').open('w', newline='') as stream:
        writer = csv.writer(stream, lineterminator='\n')
        writer.writerow(['team_id','club','league','country','primary','secondary','trim','home_away_contrast','studio_front_contrast','studio_back_contrast','kit','design_id','body','panel','binding','family','panel_seed','front','back','thumb','back_thumb'])
        for ident, team in document['clubs'].items():
            leagues[team['league']].append((ident,team))
            for side, kit in team['designs'].items():
                f = kit['files']
                writer.writerow([ident,team['name'],team['league'],team['country'],team['primary'],team['secondary'],team['trim'],team['contrast'],team['studioContrast']['front'],team['studioContrast']['back'],side,kit['id'],kit['body'],kit['motif'],kit['trim'],kit['pattern'],kit['seed'],f['front'],f['back'],f['frontThumb'],f['backThumb']])
    for league, teams in leagues.items():
        w, h = 306, 240
        sheet = Image.new('RGB',(3*w, 72+(len(teams)+2)//3*h),(18,24,32))
        draw = ImageDraw.Draw(sheet)
        draw.text((16,9),league, font=font(25),fill='#f6fafb')
        draw.text((17,42),teams[0][1]['competition']+'  /  '+str(len(teams))+' clubs',font=font(14),fill='#bbcbd4')
        for i,(ident,team) in enumerate(teams):
            x, y=(i%3)*w,72+(i//3)*h
            draw.rounded_rectangle((x+4,y+3,x+w-4,y+h-4),radius=4,fill='#25303c')
            draw.rectangle((x+12,y+14,x+16,y+31),fill=team['primary'])
            draw.text((x+22,y+11),team['name'],font=font(14),fill='#f5f6f9')
            for col,side in enumerate(('home','away','third')):
                p=out/'public'/team['designs'][side]['files']['frontThumb']
                with Image.open(p) as garment:
                    sheet.paste(garment,(x+18+col*95,y+40),garment)
                draw.text((x+53+col*95,y+207),side.upper(),anchor='mt',font=font(12),fill='#bfcdd4')
        sheet.save(report/'contact-sheets'/(league+'.webp'),quality=88,method=4)
