"""Android-like touch layout at common rotated phone viewport sizes."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:4216/')
ARTIFACTS = os.environ.get('LANDSCAPE_EVIDENCE')


def no_horizontal_clip(page):
    l = page.evaluate('''() => ({width:innerWidth, scroll:document.documentElement.scrollWidth,
        visual:visualViewport.width})''')
    assert l['scroll'] <= l['width'] + 1, l


def touch_target(locator):
    bounds = locator.bounding_box()
    assert bounds and bounds['height'] >= 43, bounds


def screenshot(page, name):
    if ARTIFACTS:
        Path(ARTIFACTS).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(Path(ARTIFACTS) / f'{name}.png'), scale='css')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    for width, height in [(915, 412), (844, 390)]:
        device = pw.devices['Galaxy S9+ landscape'].copy()
        device['viewport'] = {'width': width, 'height': height}
        device['screen'] = device['viewport'].copy()
        device['device_scale_factor'] = 1
        page = browser.new_page(**device, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(60000)
        page.goto(URL)
        click = lambda name: page.get_by_role('button', name=name, exact=True)
        for action in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
            click(action).tap()
        nav = page.get_by_role('navigation', name='Main navigation')
        menu = click('Career menu')
        touch_target(menu)
        expect(nav).not_to_be_visible()
        no_horizontal_clip(page)
        screenshot(page, f'landscape-dashboard-{width}')
        menu.tap()
        expect(nav).to_be_visible()
        click('Roster').tap()
        expect(nav).not_to_be_visible()
        no_horizontal_clip(page)
        page.set_viewport_size({'width': height, 'height': width})
        expect(menu).to_be_visible()
        expect(nav).not_to_be_visible()
        no_horizontal_clip(page)
        page.set_viewport_size({'width': width, 'height': height})
        menu.tap()
        click('Dashboard').tap()
        expect(nav).not_to_be_visible()
        click('Coach Live').tap()
        panel = page.locator('.match-view')
        panel.get_by_role('button', name='2D Court').tap()
        panel.get_by_role('button', name='Highlights').tap()
        speed = page.get_by_role('combobox', name='Playback speed')
        speed.select_option('Fast')
        touch_target(speed)
        click('Play Next Minute').tap()
        expect(page.get_by_role('region', name='Live score')).to_be_visible()
        expect(page.get_by_role('button', name='Resume Play')).to_be_visible(timeout=30000)
        no_horizontal_clip(page)
        score = page.locator('.broadcast-board')
        lens = page.locator('.court-lens')
        # Score and the actual basketball playing area should be visible together
        # once the optional pre-match chooser is dismissed, without clipping.
        score.evaluate("node => node.scrollIntoView({block:'start', behavior:'instant'})")
        box = score.bounding_box()
        floor = lens.bounding_box()
        print(f'{width}x{height}: score={box}, playing surface={floor}', flush=True)
        print('controls', page.locator('.live-clock-controls').bounding_box(), 'court HUD', page.locator('.court-hud').bounding_box(), flush=True)
        screenshot(page, f'landscape-coach-live-{width}')
        assert box and floor
        assert box['y'] >= -1 and floor['y'] >= -1
        assert floor['y'] + floor['height'] <= height + 1, (box, floor, height)
        assert floor['width'] >= 220 and floor['height'] >= 100, floor
        assert floor['x'] >= -1 and floor['x'] + floor['width'] <= width + 1, floor
        pace = page.get_by_role('combobox', name='Pace', exact=True)
        expect(pace).to_be_enabled()
        pace.select_option('Fast')
        touch_target(pace)
        expect(pace).to_have_value('Fast')
        no_horizontal_clip(page)
        page.set_viewport_size({'width': height, 'height': width})
        no_horizontal_clip(page)
        expect(pace).to_have_value('Fast')
        page.set_viewport_size({'width': width, 'height': height})
        no_horizontal_clip(page)
        expect(pace).to_have_value('Fast')
        assert not errors, errors
        page.close()
    # A mouse-driven short desktop is not treated as a phone just because its
    # window happens to be landscape and small.
    desktop = browser.new_page(viewport={'width': 915,'height': 412})
    desktop.goto(URL)
    for action in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
        desktop.get_by_role('button',name=action,exact=True).click()
    expect(desktop.get_by_role('navigation',name='Main navigation')).to_be_visible()
    expect(desktop.get_by_role('button',name='Career menu',exact=True)).not_to_be_visible()
    browser.close()
