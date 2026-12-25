"""Exercise the offline photo studio through a real career, imported roster and full player dossiers."""
import base64
import json
import os
from io import BytesIO
from urllib.parse import urlsplit

from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def png(portrait):
    image = portrait.locator('image[opacity="1"]')
    expect(image).to_be_visible(timeout=15000)
    result = image.evaluate("""async node => {
      const url = node.getAttribute('href');
      if (!url.startsWith('blob:')) throw Error('Expected a locally rendered player head');
      const blob = await (await fetch(url)).blob();
      return new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(blob);
      });
    }""")
    result = Image.open(BytesIO(base64.b64decode(result)))
    assert result.format == 'PNG' and result.mode == 'RGBA'
    assert result.getchannel('A').getextrema() == (0, 255)
    return result


def rgb_face(image):
    w, h = image.size
    # Measure the central eyes, nose and mouth, clear of the transparent border.
    return image.convert('RGB').crop((int(.26*w), int(.34*h), int(.74*w), int(.68*h)))


def difference(first, second):
    return sum(ImageStat.Stat(ImageChops.difference(first, second)).mean) / 3


def open_dossier(page, player):
    button(page, player).click()
    return page.get_by_role('img', name='Portrait of ' + player, exact=True)


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    game = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
    origin = urlsplit(game).netloc
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    unexpected, errors = [], []
    page.on('pageerror', lambda err: errors.append(str(err)))

    def local_only(route):
        uri = urlsplit(route.request.url)
        if uri.scheme in ('http', 'https') and uri.netloc != origin:
            unexpected.append(route.request.url)
            route.abort()
        else:
            route.continue_()

    page.route('**/*', local_only)
    # Count actual full-size encodes, independent of blob URL lifetimes.
    page.add_init_script(r"""{
      window.fullHeadEncodes = 0;
      window.skippedLowerFaces = 0;
      // Park the roster's quiet squad warm-up: this test needs each full-size
      // render and art request to happen exactly when a dossier asks for it.
      window.requestIdleCallback = () => 0;
      window.cancelIdleCallback = () => {};
      // Skip just the lower-face photographic layer for a control rendering
      // of the same player. All saved anatomy, eyes, nose and kit stay intact.
      const drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function(...args) {
        const [source] = args;
        if (window.omitLowerFace && source instanceof HTMLImageElement && /-features\.webp$/.test(source.src)
            && this.canvas.height === 660 && args.length === 9 && args[6] > .5*this.canvas.height) {
          window.skippedLowerFaces++;
          return;
        }
        return drawImage.apply(this, args);
      };
      const encode = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function(...args) {
        if (this.height === 660 && args[1] === 'image/png') window.fullHeadEncodes++;
        return encode.apply(this, args);
      };
    }""")
    page.goto(game)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'View club offer: Bristol Breakers').click()
    page.get_by_label('Career name').fill('Studio source')
    button(page, 'Accept job').click()
    button(page, 'Free Agents').click()
    expect(page.locator('svg[data-portrait-kind="reserve"] image[opacity="1"]').first).to_be_visible()
    academy = page.get_by_role('region', name='Club Academy')
    academy_face = academy.locator('svg[data-portrait-kind="generated"]').first
    original = png(academy_face)
    assert original.height == 144
    page.reload()
    button(page, 'Continue').click()
    button(page, 'Free Agents').click()
    restored = png(academy_face)
    assert restored.size == original.size and restored.tobytes() == original.tobytes()

    # Keep game data and import validation intact; prescribe ten identities to
    # exercise otherwise rare combinations and a full squad of dossier visits.
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    with page.expect_download() as download:
        button(page, 'Export Studio source').click()
    fixture = json.loads(download.value.path().read_text())
    roster = fixture['selectedTeamState']['roster']
    seeds = [23, 31, *range(201, 209)]
    for player, seed in zip(roster, seeds, strict=True):
        player['appearance'] = {'version': 2, 'seed': seed, 'detailSeed': 37}
    page.get_by_label('Import a save file').set_input_files({
        'name': 'studio-test.json', 'mimeType': 'application/json', 'buffer': json.dumps(fixture).encode(),
    })
    page.get_by_label('Career name').fill('Studio dossier QA')
    button(page, 'Import and continue').click()
    button(page, 'Roster').click()
    names = [p['name'] for p in roster]
    compact = [png(button(page, n).locator('svg.player-portrait')) for n in names[:2]]
    full, base_requests = [], []
    page.on('request', lambda req: base_requests.append(req.url) if '/reserve/' in req.url and '/compact/' not in req.url else None)
    for n in names[:2]:
        full.append(png(open_dossier(page, n)))
        button(page, 'Back to roster').click()
    assert {urlsplit(u).path.split('/')[-1] for u in base_requests} == {'08.webp', '08-features.webp'}
    assert full[0].size == full[1].size and full[0].height == 660
    assert compact[0].size == compact[1].size and compact[0].height == 144
    full_delta = difference(rgb_face(full[0]), rgb_face(full[1]))
    assert full_delta > 3, 'Two same-base players should differ inside the face'
    scale_delta = difference(rgb_face(compact[0]), rgb_face(full[0].resize(compact[0].size, Image.Resampling.LANCZOS)))
    assert scale_delta < 12, 'Roster and dossier should depict the same face'

    before = page.evaluate('window.fullHeadEncodes')
    assert png(open_dossier(page, names[0])).tobytes() == full[0].tobytes()
    button(page, 'Back to roster').click()
    assert page.evaluate('window.fullHeadEncodes') == before
    with_mouth = {names[1]: full[1]}
    for n in names[2:]:
        portrait = open_dossier(page, n)
        expect(portrait.locator('image[opacity="1"]')).to_be_visible(timeout=15000)
        if n == names[3]:
            with_mouth[n] = png(portrait)
        button(page, 'Back to roster').click()
    # Browsing a whole squad keeps every dossier face warm: the first player
    # is shown again from the shared cache, identical and without re-rendering.
    before = page.evaluate('window.fullHeadEncodes')
    assert png(open_dossier(page, names[0])).tobytes() == full[0].tobytes()
    assert page.evaluate('window.fullHeadEncodes') == before

    # Each resolution can supply the other one's missing pixels. Revisit
    # without a page reload to ensure a successful substitute was not cached.
    def reopen_roster():
        page.reload()
        button(page, 'Continue').click()
        button(page, 'Roster').click()

    small_atlas = '**/reserve/compact/08-features.webp'
    page.route(small_atlas, lambda route: route.abort())
    reopen_roster()
    first_head = button(page, names[0]).locator('svg.player-portrait')
    substitute = png(first_head)
    assert substitute.height == 144 and substitute.tobytes() != compact[0].tobytes()
    assert difference(rgb_face(compact[0]), rgb_face(substitute)) < 8
    page.unroute(small_atlas)
    button(page, 'Dashboard').click()
    button(page, 'Roster').click()
    assert png(first_head).tobytes() == compact[0].tobytes()

    large_base = '**/reserve/08.webp'
    page.route(large_base, lambda route: route.abort())
    # Start fresh so earlier full-size face results cannot satisfy this request.
    reopen_roster()
    substitute = png(open_dossier(page, names[0]))
    assert substitute.height == 660 and substitute.tobytes() != full[0].tobytes()
    assert difference(rgb_face(full[0]), rgb_face(substitute)) < 12
    page.unroute(large_base)
    button(page, 'Back to roster').click()
    assert png(open_dossier(page, names[0])).tobytes() == full[0].tobytes()

    both_atlases = '**/08-features.webp'
    page.route(both_atlases, lambda route: route.abort())
    reopen_roster()
    expect(first_head.locator('[data-portrait-layer="illustration"]')).to_be_visible()
    expect(first_head.locator('image[id$="-plate"]')).to_have_count(0)
    expect(first_head.locator('image[data-uniform-source]')).to_have_count(1)
    page.unroute(both_atlases)
    button(page, 'Dashboard').click()
    button(page, 'Roster').click()
    assert png(first_head).tobytes() == compact[0].tobytes()
    # Seed 31 uses the clean-shaven 08 base and seed 202 the bearded 04 base.
    # Compare each with an otherwise identical render that omits only the mouth.
    page.evaluate('window.omitLowerFace = true')
    mouth_deltas = []
    for n, normal in with_mouth.items():
        control = png(open_dossier(page, n))
        button(page, 'Back to roster').click()
        width, height = normal.size
        upper = (0, 0, width, round(.45*height))
        lower = (round(.30*width), round(.57*height), round(.70*width), round(.77*height))
        assert normal.crop(upper).tobytes() == control.crop(upper).tobytes()
        delta = difference(normal.crop(lower).convert('RGB'), control.crop(lower).convert('RGB'))
        assert delta > 1.5, f'Lower-face photography should change central mouth and chin pixels: {delta}'
        mouth_deltas.append(round(delta, 2))
    assert page.evaluate('window.skippedLowerFaces') == 2
    assert not unexpected and not errors, (unexpected, errors)
    print(f'Studio verified at 144 and 660 px. Same-base facial difference {full_delta:.2f}/255, '
          f'compact-to-dossier difference {scale_delta:.2f}/255, isolated mouth differences {mouth_deltas}/255. '
          'Cache, reload, offline and fallback passed.')
    browser.close()
