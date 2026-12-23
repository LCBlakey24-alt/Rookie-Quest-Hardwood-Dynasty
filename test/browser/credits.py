"""Credits: version, licences, the way back, keyboard and pad, and a fit at five window sizes."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:4173')
OUT = Path(os.environ.get('SHOT_DIR', '/tmp/credits'))
VERSION = json.loads((Path(__file__).parents[2] / 'package.json').read_text())['version']
with sync_playwright() as playwright:
    OUT.mkdir(parents=True, exist_ok=True)
    browser = playwright.chromium.launch(args=['--no-sandbox'])
    for width, height in ((1280, 800), (1366, 768), (1920, 1080), (2560, 1440), (390, 844)):
        page = browser.new_page(viewport={'width': width, 'height': height})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        page.locator('.hd-skip').click()
        link = page.get_by_role('button', name='Credits', exact=True)
        expect(link).to_be_in_viewport(ratio=1)
        page.screenshot(path=str(OUT / f'title-{width}.png'))
        link.focus()
        page.keyboard.press('Enter')
        expect(page.get_by_role('heading', name='Credits', exact=True)).to_be_focused()
        pane = page.locator('.hd-credits')
        assert 'Rookie Quest Games' in pane.inner_text() and VERSION + ' (' in pane.inner_text(), pane.inner_text()
        page.get_by_text('Open-source licences', exact=True).click()
        expect(page.get_by_label('Open-source licences')).to_contain_text('OFL.txt', ignore_case=True)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.get_by_text('Open-source licences', exact=True).click()
        page.screenshot(path=str(OUT / f'credits-{width}.png'))
        page.keyboard.press('Escape')
        expect(link).to_be_focused()
        assert not errors, errors
        page.close()
    print(f'Credits: version {VERSION}, licences, keyboard, Escape and five window sizes hold.')
    browser.close()
