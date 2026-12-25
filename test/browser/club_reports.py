"""Open a specific earlier fixture from each entry point and check it against a disposable save."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 930}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def snap(name):
        if path := os.getenv('SCREENSHOT_DIR'):
            page.evaluate('document.fonts.ready')
            page.screenshot(path=str(Path(path, name + '.png')))

    def export():
        button('Main menu').click()
        button('Load Game').click()
        with page.expect_download() as download:
            button('Export Bristol Breakers').click()
        save = json.loads(Path(download.value.path()).read_bytes())
        button('Open Bristol Breakers').click()
        return save

    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
        button(name).click()
    table = page.get_by_role('table', name='League standings')
    expect(table.locator('tbody tr[aria-current=true] td').first).to_have_text('—')
    form = page.get_by_role('article', name='Recent form')
    expect(form).to_have_count(0)
    for i in range(6):
        button('Quick Sim My Next Game').click()
        expect(form.get_by_role('button', name='Review latest game')).to_be_visible()
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    save = export()
    club = save['selectedTeamId']
    games = [r for r in save['results'] if club in [r['homeTeamId'], r['awayTeamId']]]
    assert len(games) == 6
    scores = form.locator('li button')
    expect(scores).to_have_count(5)
    for index, match in enumerate(games[::-1][:5]):
        points = [match['homeScore'], match['awayScore']]
        if match['awayTeamId'] == club:
            points.reverse()
        expect(scores.nth(index).locator('strong')).to_have_text('–'.join(map(str, points)))
        expect(scores.nth(index).locator('b')).to_have_text('W' if match['winnerTeamId'] == club else 'L')
    expect(page.locator('.gm-fixture-club').filter(has_text='Bristol').locator('.pairing-form b')).to_have_text(
        ['W' if match['winnerTeamId'] == club else 'L' for match in games[-5:]])
    snap('matchday')
    form.evaluate('el => el.scrollIntoView({block:"center"})')
    snap('dashboard-form')
    report = page.locator('dialog.past-report')

    def review(control, match, check_mobile=False):
        control.click()
        expect(report).to_be_visible()
        expect(report.get_by_role('button', name='Watch replay')).to_have_count(0)
        for i, side in enumerate(('home', 'away')):
            expect(report.get_by_role('table', name='Score by period').locator('tbody tr').nth(i).locator('td').last).to_have_text(str(match[side+'Score']))
            lead = max(match[side+'BoxScore'], key=lambda row: row['points'])
            expect(report.locator('.result-player-box').nth(i)).to_contain_text(lead['playerName'])
        if check_mobile:
            snap('past-report')
            for width in (390, 320):
                page.set_viewport_size({'width': width, 'height': 800})
                assert report.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), width
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
                snap('report-' + str(width))
            page.set_viewport_size({'width': 1440, 'height': 930})
        page.keyboard.press('Escape')
        expect(report).to_have_count(0)
        expect(control).to_be_focused()

    review(scores.nth(3), games[2], True)
    button('Full schedule').click()
    review(page.locator('.fixture-row button.fixture-score.final').first, games[0])
    button('Month view').click()
    while button('Previous month').is_enabled():
        button('Previous month').click()
    button('Next month').click()
    page.locator('.full-month-cell:has(time[datetime="2026-10-04"])').click()
    review(page.locator('.full-month-fixtures .game-report-open').first, games[1])
    button('Close calendar').click()
    button('Results').click()
    review(page.locator('.box-score-row .game-report-open').last, games[0])
    assert save['results'] == export()['results']
    assert not errors, errors
    print('Six games, last five, reload, history, schedule, calendar, mobile, focus and read-only checks passed.')
    browser.close()
