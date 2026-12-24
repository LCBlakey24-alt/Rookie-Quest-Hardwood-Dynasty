"""The demo stops after eight games of your club, keeps the career, and never plays a ninth. The career goes on in the full
game, and one that has gone further opens in the demo to look at only. Uses disposable fictional careers.
Needs both builds: npm run build:demo and npm run build, each served by a preview.
DEMO_URL=http://127.0.0.1:4177 GAME_URL=http://127.0.0.1:4175 python test/browser/demo_edition.py"""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

DEMO, FULL = os.getenv('DEMO_URL', 'http://127.0.0.1:4177'), os.getenv('GAME_URL', 'http://127.0.0.1:4175')
SHOTS = os.getenv('DEMO_SCREENSHOTS')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    errors = []

    def open_game(url):
        page = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True).new_page()
        page.set_default_timeout(30000)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        return page

    button = lambda page, name: page.get_by_role('button', name=name, exact=True)
    saved = lambda page: expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    report = lambda page: page.locator('.demo-report')
    fact = lambda page, name: report(page).locator('dl > div').filter(has=page.get_by_text(name, exact=True)).locator('dd').inner_text()

    def carry(origin, target):
        """Exports the career from one edition and opens it in the other."""
        saved(origin)
        button(origin, 'Main menu').click()
        button(origin, 'Load Game').click()
        with origin.expect_download() as download:
            origin.get_by_role('button', name=re.compile('^Export')).first.click()
        file = {'name': 'career.json', 'mimeType': 'application/json', 'buffer': Path(download.value.path()).read_bytes()}
        target.reload()
        button(target, 'Load Game').click()
        target.get_by_label('Import a save file').set_input_files(file)
        button(target, 'Import and continue').click()
        expect(target.locator('.gm-career-view').first).to_be_visible()

    demo = open_game(DEMO)
    expect(demo.locator('.demo-title-note')).to_contain_text('8 games')
    expect(demo.get_by_role('button', name=re.compile('Solo'))).to_have_count(0)
    for name in ('New GM Career', 'View club offer: Bristol Breakers', 'Accept job'):
        button(demo, name).click()
    chip = demo.locator('.demo-chip')
    expect(chip).to_have_text('Demo · game 1 of 8')

    # A match left half way is picked up where it was, and counts once.
    demo.emulate_media(reduced_motion='reduce')
    button(demo, 'Coach Live').click()
    button(demo, 'Play Next Minute').click()
    expect(button(demo, 'Play Next Minute')).to_be_enabled(timeout=60000)
    saved(demo)
    demo.reload()
    button(demo, 'Continue').click()
    for _ in range(80):
        if button(demo, 'View Results').count():
            break
        button(demo, 'Advance to next period' if button(demo, 'Advance to next period').count() else 'Play Next Minute').click()
    button(demo, 'View Results').click()
    button(demo, 'Dashboard').click()
    expect(chip).to_have_text('Demo · game 2 of 8')

    # The rest in one go. It stops at the eighth, not at the end of the season.
    demo.locator('.match-day-shortcuts summary').click()
    button(demo, 'Play Out the Demo').click()
    expect(report(demo)).to_be_visible(timeout=60000)
    expect(report(demo)).to_contain_text('Demo complete · 8 games')
    record = fact(demo, 'Record')
    assert sum(map(int, record.split('–'))) == 8, record
    if SHOTS: demo.screenshot(path=f'{SHOTS}/demo-report.png')

    def closed(page):
        """There is no way left to play or to pass a day, on any page."""
        for place in ('Dashboard', 'Schedule', 'Playoffs', 'Summary', 'Roster'):
            page.get_by_role('navigation', name='Main navigation').get_by_role('button', name=place, exact=True).click()
            expect(page.get_by_role('button', name=re.compile('^(Coach Live|Quick Sim|Advance One Day|Play Out|Finish Regular|Simulate|Start Season)'))).to_have_count(0)
        # Space is the shortcut for Continue. It leads to the report and no further.
        page.get_by_role('button', name=re.compile('^See your demo report')).click()
        expect(report(page)).to_be_visible()

    closed(demo)
    saved(demo)
    demo.reload()
    button(demo, 'Continue').click()
    expect(report(demo)).to_be_visible()
    assert fact(demo, 'Record') == record
    closed(demo)

    # The same career in the full game: nothing is lost and the next game can be played.
    full = open_game(FULL)
    carry(demo, full)
    expect(full.locator('.demo-chip, .demo-report')).to_have_count(0)
    expect(full.get_by_role('definition').filter(has_text=record).first).to_be_visible()
    for _ in range(2):
        button(full, 'Quick Sim My Next Game').click()
        saved(full)
        button(full, 'Dashboard').click()

    # And back in the demo it can be looked at, not played.
    carry(full, demo)
    expect(report(demo)).to_contain_text('This career has gone past the demo')
    expect(report(demo)).to_contain_text('Nothing in it is lost')
    assert sum(map(int, fact(demo, 'Record').split('–'))) == 10
    closed(demo)
    assert not errors, errors
    browser.close()
print('PASS demo edition: stops at eight games, survives a reload and goes on in the full game')
