"""Verify the real versioned update history, viewport fit, and returning career."""
import json
import os
import subprocess
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
ROOT = Path(__file__).parents[2]
VERSION = json.loads((ROOT / 'package.json').read_text())['version']
RELEASES = json.loads(subprocess.check_output(
    ['node', '--input-type=module', '-e', "import {releaseNotes} from './src/data/releaseNotes.ts'; console.log(JSON.stringify(releaseNotes))"],
    cwd=ROOT, text=True))
PAGES = [section for release in RELEASES for section in release['pages']]

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for width, height in [(1280, 720), (1920, 1080), (390, 844), (844, 390)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        badge = page.get_by_role('button', name=f"v{VERSION} · What's new", exact=True)
        expect(badge).to_be_visible()
        if width >= 844:
            expect(badge).to_be_in_viewport(ratio=1)
        badge.focus()
        page.keyboard.press('Enter')
        expect(page.get_by_role('heading', name="What's new", exact=True)).to_be_focused()
        expect(page.get_by_text(f'Version {VERSION} · Playtest')).to_be_visible()
        previous = page.get_by_role('button', name='Previous', exact=True)
        next_button = page.get_by_role('button', name='Next', exact=True)
        expect(previous).to_be_disabled()
        for i, section in enumerate(PAGES):
            heading = section['title']
            expect(page.get_by_role('heading', name=heading, exact=True)).to_be_visible()
            for change in section['changes']:
                expect(page.get_by_text(change, exact=True)).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            if width >= 844:
                assert page.evaluate('document.documentElement.scrollHeight <= innerHeight+1'), (width,height,heading)
            if i < len(PAGES) - 1:
                next_button.click()
        expect(next_button).to_be_disabled()
        if len(PAGES) > 1:
            previous.click()
            expect(page.get_by_role('heading', name=PAGES[-2]['title'], exact=True)).to_be_visible()
        page.keyboard.press('Escape')
        expect(badge).to_be_focused()
        page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
        page.get_by_role('button', name='View club offer: Bristol Breakers').click()
        page.get_by_role('button', name='Accept job', exact=True).click()
        expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
        page.reload()
        expect(page.get_by_role('button', name='Continue', exact=True)).to_be_visible()
        if width >= 844:
            expect(badge).to_be_in_viewport(ratio=1)
            assert page.evaluate('document.documentElement.scrollHeight <= innerHeight+1')
        badge.click()
        expect(page.get_by_role('heading', name=PAGES[0]['title'], exact=True)).to_be_visible()
        page.get_by_role('button', name='Back to main menu').click()
        page.get_by_role('button', name='Continue', exact=True).click()
        expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
        assert not errors, errors
        page.close()
        print(f'{width}×{height}: version, update pages, keyboard return, career retained', flush=True)
    browser.close()
