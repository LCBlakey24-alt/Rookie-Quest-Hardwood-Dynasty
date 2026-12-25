"""The 3D court shows the same recorded play as the flat one, never decides anything, and always leaves a court to watch.
Uses disposable fictional careers. Headless browsers draw in software, so these checks switch 3D on by hand.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/court_3d.py"""
import io
import os
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import URL

CHOICE = "localStorage.getItem('hardwood-court-dimension')"
# The scoreline appears on the hall's own screen, so nothing the page itself shows may differ.
PLAY = "document.querySelector('.court-stage [data-ball]')?.getAnimations().map(a => a.effect.getComputedTiming().progress)[0]"


def open_match(page):
    page.set_default_timeout(30000)
    page.goto(URL)
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job', 'Coach Live'):
        page.get_by_role('button', name=name, exact=True).click()
    return page.get_by_role('region', name='Tactical court', exact=True).locator('.court-stage')


def shades(picture):
    """How many clearly different colours a picture has. A blank canvas has one."""
    from PIL import Image
    image = Image.open(io.BytesIO(picture)).convert('RGB').resize((64, 36))
    return len(image.quantize(64).convert('RGB').getcolors())


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 960})
    errors, fetched = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('request', lambda request: 'Court3D' in request.url and fetched.append(request.url))
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    stage = open_match(page)

    # Software drawing is too slow to be anyone's first impression, so the flat court opens and 3D is not even downloaded.
    toggle, flat = (stage.get_by_role('button', name=name) for name in ('3D court', '2D court'))
    expect(stage).to_have_attribute('data-dimension', 'flat')
    expect(toggle).to_have_attribute('aria-pressed', 'false')
    assert not fetched and page.evaluate(CHOICE) is None
    toggle.click()
    expect(stage).to_have_attribute('data-dimension', '3d', timeout=60000)
    expect(toggle).to_have_attribute('aria-pressed', 'true')
    assert page.evaluate(CHOICE) == '3d' and len(fetched) == 1, fetched
    canvas = stage.locator('.court-3d canvas')
    expect(canvas).to_have_count(1)
    expect(page.get_by_role('img', name='Bristol Breakers and Glasgow Giants · 3D court')).to_be_visible()
    expect(stage.locator('.court-broadcast')).to_be_hidden()
    pictures = []
    chosen_camera = stage.get_by_label('Court camera')
    expect(chosen_camera).to_have_value('television')
    for camera in ('television', 'broadcast', 'tactical', 'corner', 'courtside', 'basket'):
        chosen_camera.select_option(camera)
        page.wait_for_timeout(300)
        pictures.append(canvas.screenshot())
        assert shades(pictures[-1]) > 12, f'{camera} camera shows a blank court'
    # While the match waits the television camera holds its wide shot, which is the sideline view.
    assert len(set(pictures[1:])) == 5, 'Two cameras show the same picture'
    # The two close cameras need 3D. The flat court shows its usual view, and 3D goes back to the one you chose.
    flat.click()
    expect(stage).to_have_attribute('data-dimension', 'flat')
    expect(chosen_camera).to_have_value('broadcast')
    expect(chosen_camera.locator('option')).to_have_count(3)
    expect(stage.locator('.court-broadcast')).to_have_attribute('data-camera', 'broadcast')
    toggle.click()
    expect(stage).to_have_attribute('data-dimension', '3d', timeout=60000)
    expect(chosen_camera).to_have_value('basket')
    chosen_camera.select_option('broadcast')

    # Clicking one of your own players on the court opens the change for that player.
    area = canvas.bounding_box()
    chosen = None
    for step in range(40 * 24):
        x, y = area['x'] + area['width'] * (.1 + step % 40 * .02), area['y'] + area['height'] * (.35 + step // 40 * .025)
        page.mouse.move(x, y)
        if canvas.evaluate('node => node.style.cursor') == 'pointer':
            page.mouse.click(x, y)
            chosen = x, y
            break
    assert chosen, 'No player on the court can be picked'
    expect(button('Confirm substitution')).to_be_visible()
    page.keyboard.press('Escape')

    # The play, its clock and the score run exactly as they do on the flat court, whichever one is showing.
    page.get_by_label('Playback speed').select_option('Medium')
    button('Tip Off').click()
    page.wait_for_function(PLAY + ' > .02 && ' + PLAY + ' < .6')
    before = page.evaluate(PLAY) or 0  # nothing between two plays
    picture = canvas.screenshot()
    page.wait_for_function(PLAY + ' > ' + str(before))
    assert picture != canvas.screenshot(), 'The 3D court is not moving'
    flat.click()
    expect(stage).to_have_attribute('data-dimension', 'flat')
    expect(canvas).to_have_count(0)
    toggle.click()
    expect(stage).to_have_attribute('data-dimension', '3d', timeout=60000)
    expect(button('Instant replay')).to_be_enabled(timeout=60000)

    # A replay has its own court, and closing it gives the graphics memory back.
    button('Instant replay').click()
    dialog = page.get_by_role('dialog', name='Match replay')
    expect(dialog.locator('.court-stage')).to_have_attribute('data-dimension', '3d', timeout=60000)
    expect(page.locator('.court-3d canvas')).to_have_count(2)
    score = page.locator('.broadcast-board').inner_text()
    button('Pause replay').click()
    timeline = page.get_by_label('Replay timeline')
    timeline.press('Home')
    page.wait_for_timeout(400)
    first = dialog.locator('.court-3d canvas').screenshot()
    timeline.press('End')
    page.wait_for_timeout(400)
    assert first != dialog.locator('.court-3d canvas').screenshot(), 'Seeking does not change the 3D picture'
    assert page.locator('.broadcast-board').inner_text() == score
    for width in (360, 740, 1024, 1440):
        page.set_viewport_size({'width': width, 'height': 900})
        assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), width
        page.wait_for_timeout(200)
        box, view = dialog.locator('.court-3d canvas').bounding_box(), dialog.locator('.court-view').bounding_box()
        assert abs(box['width'] - view['width']) < 2 and abs(box['height'] - view['height']) < 2, (width, box, view)
    button('Back to match').click()
    expect(page.locator('.court-3d canvas')).to_have_count(1)

    # Losing the graphics card mid-match falls back to the flat court and says so. The match carries on.
    canvas.evaluate("node => node.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))")
    expect(stage).to_have_attribute('data-dimension', 'flat')
    expect(stage.locator('.court-notice')).to_contain_text('could not be drawn')
    expect(stage.locator('.court-broadcast')).to_be_visible()
    expect(page.locator('.court-3d canvas')).to_have_count(0)
    toggle.click()
    expect(stage).to_have_attribute('data-dimension', '3d', timeout=60000)
    expect(stage.locator('.court-notice')).to_have_count(0)
    assert not errors, errors
    page.close()

    # Models that will not load leave the flat court up. Asking again once they are back works.
    broken = browser.new_page(viewport={'width': 1280, 'height': 800})
    broken.route('**/models/*.bin', lambda route: route.abort())
    stage = open_match(broken)
    stage.get_by_role('button', name='3D court').click()
    expect(stage.locator('.court-notice')).to_contain_text('could not be drawn', timeout=60000)
    expect(stage).to_have_attribute('data-dimension', 'flat')
    expect(stage.locator('.court-broadcast')).to_be_visible()
    # The players are back, but the crowd is not.
    broken.unroute('**/models/*.bin')
    broken.route('**/models/crowd.bin', lambda route: route.abort())
    stage.get_by_role('button', name='3D court').click()
    expect(stage).to_have_attribute('data-dimension', 'flat', timeout=60000)
    expect(stage.locator('.court-notice')).to_contain_text('could not be drawn', timeout=60000)
    broken.unroute('**/models/crowd.bin')
    stage.get_by_role('button', name='3D court').click()
    expect(stage).to_have_attribute('data-dimension', '3d', timeout=60000)
    expect(stage.locator('.court-notice')).to_have_count(0)
    broken.close()

    # Someone who prefers less movement gets the flat court first, and a still 3D picture if they ask for one.
    calm = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    stage = open_match(calm)
    expect(stage).to_have_attribute('data-dimension', 'flat')
    stage.get_by_role('button', name='3D court').click()
    expect(stage).to_have_attribute('data-dimension', '3d', timeout=60000)
    calm.wait_for_timeout(300)
    still = stage.locator('.court-3d canvas').screenshot()
    calm.wait_for_timeout(700)
    assert still == stage.locator('.court-3d canvas').screenshot(), 'A still court moved'
    calm.close()
    browser.close()

    # A computer that cannot draw 3D at all is never offered it, even after choosing it elsewhere.
    plain = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--disable-3d-apis'])
    page = plain.new_page(viewport={'width': 1280, 'height': 800})
    page.add_init_script("localStorage.setItem('hardwood-court-dimension', '3d')")
    stage = open_match(page)
    expect(stage).to_have_attribute('data-dimension', 'flat')
    expect(stage.get_by_role('button', name='3D court')).to_have_count(0)
    expect(page.get_by_role('button', name='3D match')).to_be_disabled()
    expect(stage.locator('.court-broadcast')).to_be_visible()
    plain.close()
    print('3D court: opens on request, six cameras, picking players, live play, replay, seeking, sizes, lost graphics, missing models, reduced motion and no 3D passed.')
