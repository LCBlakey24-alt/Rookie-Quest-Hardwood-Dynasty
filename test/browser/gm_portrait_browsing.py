"""Playtest the screens a GM revisits: roster dossiers, generated faces and staff offers.

Face images are the portrait <image> with an opacity fade; kit thumbnails and crests in the same SVG have none.

Covers four regressions found in an independent playtest:
- returning to the roster or revisiting a dossier blanked faces for several frames;
- the tenth dossier in a browse evicted the first and re-rendered it;
- eye donors carried their own brows over the base photograph's (double or mistinted brows),
  and plate 21's lock rode into two eye patches;
- closing a staff offer dropped keyboard and controller focus.
"""
import base64
import json
import os
import sys
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / 'scripts'))
from portrait_eye_retouch import curl  # noqa: E402

geometry = json.loads((root / 'src/data/studioGeometry.json').read_text())
# Fixed identities: seed 97 puts plate 03's second eye donor (whose brows were
# mistinted and doubled) on the first player; seed 7 uses plate 12's first donor.
SEEDS = [(97, 2), (7, 11), *[(s, None) for s in range(201, 211)]]

SAMPLER = r"""{
  window.portraitFrames = [];
  window.fullHeadEncodes = 0;
  const encode = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function(...args) {
    if (this.height === 660) window.fullHeadEncodes++;
    return encode.apply(this, args);
  };
  // Control rendering: skip only the masked eye-donor layer.
  const drawImage = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function(...args) {
    if (window.omitEyeLayer && args[0] instanceof HTMLCanvasElement && this.canvas.height === 660 && args.length === 3) return;
    return drawImage.apply(this, args);
  };
  const read = svg => {
    const image = svg.querySelector('image[opacity]');
    return { label: svg.getAttribute('aria-label'), shown: !!image && image.getAttribute('opacity') === '1' };
  };
  const tick = () => {
    const dossier = document.querySelector('.gm-profile-identity svg.player-portrait');
    window.portraitFrames.push({
      heading: document.querySelector('.gm-profile-identity h2')?.textContent ?? null,
      dossier: dossier ? read(dossier) : null,
      rows: [...document.querySelectorAll('[data-profile-player] svg.player-portrait')].map(read),
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}"""


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def png(portrait):
    image = portrait.locator('image[opacity="1"]:not([data-uniform-source])')
    expect(image).to_be_visible(timeout=20000)
    data = image.evaluate("""async node => {
      const blob = await (await fetch(node.getAttribute('href'))).blob();
      return new Promise(resolve => { const r = new FileReader(); r.onload = () => resolve(r.result.split(',')[1]); r.readAsDataURL(blob); });
    }""")
    return Image.open(BytesIO(base64.b64decode(data))).convert('RGB')


def band(image, g, top, bottom, half_width):
    pad = (image.width - g['width']) // 2
    x, y, d = g['eyeX'] + pad, g['eyeY'], g['eyeDistance']
    return image.crop((round(x - half_width*d), round(y + top*d), round(x + half_width*d), round(y + bottom*d)))


def difference(first, second):
    return sum(ImageStat.Stat(ImageChops.difference(first, second)).mean) / 3


def faces_ready(page, selector):
    page.wait_for_function("""s => [...document.querySelectorAll(s)].every(i => i.getAttribute('opacity') === '1')""",
                           arg=selector, timeout=30000)


game = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
origin = urlsplit(game).netloc

# The stray lock is gone from both shipped resolutions of both affected eye patches.
for key in ('01', '12'):
    for folder in ('', 'compact/'):
        atlas = Image.open(root / f'public/art/portraits/reserve/{folder}{key}-features.webp').convert('RGBA')
        assert not curl(atlas, geometry[int(key) - 1]).any(), f'{folder}{key} still has the donor lock'

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    fixture = None
    for motion in ('reduce', 'no-preference'):
        page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion=motion)
        page.set_default_timeout(20000)
        errors, external = [], []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.route('**/*', lambda route: route.continue_() if urlsplit(route.request.url).netloc == origin
                   else (external.append(route.request.url), route.abort()))
        page.add_init_script(SAMPLER)
        page.goto(game)
        if fixture is None:
            button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
            button(page, 'View club offer: Bristol Breakers').click()
            page.get_by_label('Career name').fill('Portrait browsing')
            button(page, 'Accept job').click()
            button(page, 'Main menu').click()
            button(page, 'Load Game').click()
            with page.expect_download() as download:
                button(page, 'Export Portrait browsing').click()
            fixture = json.loads(download.value.path().read_text())
            roster = fixture['selectedTeamState']['roster']
            while len(roster) < len(SEEDS):
                clone = dict(roster[len(roster) % 5], id=f'browse-extra-{len(roster)}', name=f'Extra Prospect {len(roster)}')
                roster.append(clone)
            for player, (seed, _) in zip(roster, SEEDS):
                player['appearance'] = {'version': 2, 'seed': seed, 'detailSeed': 37}
            page.goto(game)
        page.locator('#hd-title-load').click()
        page.get_by_label('Import a save file').set_input_files({
            'name': 'browse.json', 'mimeType': 'application/json', 'buffer': json.dumps(fixture).encode()})
        page.get_by_label('Career name').fill('Portrait browsing ' + motion)
        button(page, 'Import and continue').click()
        button(page, 'Roster').click()
        faces_ready(page, '[data-profile-player] svg.player-portrait image[opacity]')
        button(page, 'Sort: OVR').click()
        ids = page.eval_on_selector_all('[data-profile-player]', 'rows => rows.map(r => r.dataset.profilePlayer)')[:10]
        page.evaluate('window.scrollTo(0, 400)')
        scroll = page.evaluate('scrollY')
        for visit, player in enumerate(ids + ids[::-1]):
            repeat = visit >= len(ids)
            start = page.evaluate('portraitFrames.length')
            encodes = page.evaluate('fullHeadEncodes')
            page.locator(f'[data-profile-player="{player}"]').click()
            faces_ready(page, '.gm-profile-identity svg.player-portrait image[opacity]')
            button(page, 'Attributes').click()
            opened = page.evaluate('portraitFrames.length')
            button(page, 'Back to roster').click()
            faces_ready(page, '[data-profile-player] svg.player-portrait image[opacity]')
            page.wait_for_timeout(80)
            frames = page.evaluate('s => portraitFrames.slice(s)', start)
            dossier = [f for f in frames[:opened - start] if f['dossier']]
            back = [f for f in frames[opened - start:] if not f['dossier']]
            stale = [f for f in dossier if f['heading'] and f['dossier']['label'] != 'Portrait of ' + f['heading']]
            assert not stale, f'{player}: a previous face showed under {stale[0]["heading"]}'
            assert all(r['shown'] for f in back for r in f['rows']), f'{player}: roster faces blanked on return'
            if repeat:
                assert all(f['dossier']['shown'] for f in dossier), f'{player}: a revisited dossier face blanked'
                assert page.evaluate('fullHeadEncodes') == encodes, f'{player}: a revisited dossier face re-rendered'
            expect(page.locator(f'[data-profile-player="{player}"]')).to_be_focused()
            assert page.evaluate('scrollY') == scroll, f'{player}: roster scroll moved'

        if motion == 'reduce':
            # Eye donors keep the base photograph's brows: compared with the same head
            # rendered without the eye layer, the brows are identical and the eyes differ.
            name = fixture['selectedTeamState']['roster'][0]['name']
            g = geometry[SEEDS[0][1]]
            button(page, name).click()
            normal = png(page.get_by_role('img', name='Portrait of ' + name, exact=True))
            page.reload()
            button(page, 'Continue').click()
            page.evaluate('window.omitEyeLayer = true')
            button(page, 'Roster').click()
            button(page, name).click()
            control = png(page.get_by_role('img', name='Portrait of ' + name, exact=True))
            page.evaluate('window.omitEyeLayer = false')
            brows = difference(band(normal, g, -.45, -.24, .8), band(control, g, -.45, -.24, .8))
            eyes = difference(band(normal, g, -.06, .06, .75), band(control, g, -.06, .06, .75))
            assert brows < .6, f'Donor brows leaked over the base brows ({brows:.2f}/255)'
            assert eyes > 4, f'The donor eyes are missing ({eyes:.2f}/255)'

            # Closing a staff offer returns focus to that candidate, in view.
            button(page, 'Staff').click()
            button(page, 'Staff Recruitment').click()
            offer = page.locator('button[aria-label^="Make offer to "]:enabled').nth(7)
            label = offer.get_attribute('aria-label')
            offer.focus()
            page.keyboard.press('Enter')
            expect(page.get_by_role('button', name='Close offer')).to_be_visible()
            page.get_by_role('button', name='Close offer').focus()
            page.keyboard.press('Enter')
            restored = page.locator(f'button[aria-label="{label}"]')
            expect(restored).to_be_focused()
            expect(restored).to_be_in_viewport()
        assert not errors and not external, (errors, external)
        page.close()
    browser.close()
print(f'Browsed 10 dossiers forward and back with and without motion: no stale or blank faces, no repeat renders, '
      f'focus and scroll kept. Base brows kept ({brows:.2f}/255) with donor eyes ({eyes:.2f}/255); '
      'donor lock cleared; staff offer focus returned.')
