"""Play two Bristol games and compare the earlier recording after reload to its original tape."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 980}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def coach_live():
        button('Coach Live').click()
        for _ in range(80):
            if button('View Results').count():
                break
            button('Advance to next period' if button('Advance to next period').count() else 'Play Next Minute').click()
        button('View Results').click()
        expect(button('Watch replay')).to_be_visible()
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
        clubs = page.get_by_role('table', name='Score by period').locator('tbody abbr')
        expect(clubs).to_have_count(2)
        return clubs.evaluate_all('rows => rows.map(row => row.title)')

    def export_save():
        button('Main menu').click()
        button('Load Game').click()
        with page.expect_download() as download:
            button('Export Bristol Breakers').click()
        save = json.loads(Path(download.value.path()).read_bytes())
        button('Open Bristol Breakers').click()
        return save

    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
        button(name).click()

    home, away = coach_live()
    opponent = away if home == 'Bristol Breakers' else home
    original = next(game for game in export_save()['results'] if game.get('liveReplay'))
    tape = original['liveReplay']
    scores = [str(original[side + 'Score']) for side in ('home', 'away')]
    baskets = [play for minute in tape['court']['minutes'] for play in minute['plays'] if play['action'].get('points')]
    last = baskets[-1]['action']
    scorer = next(row for row in original[last['side'] + 'BoxScore'] if row['playerId'] == last['playerId'])

    newer = coach_live()
    assert opponent not in newer, 'Expected Bristol to face two different opening opponents'
    page.reload()
    button('Continue').click()
    save = export_save()
    # Other league fixtures can precede Bristol and older saves lack fixture IDs.
    fields = ('fixtureId', 'homeTeamId', 'awayTeamId', 'homeScore', 'awayScore')
    older = next(game for game in save['results'] if all(game.get(key) == original.get(key) for key in fields))
    assert older.get('recording') and not older.get('liveReplay'), 'Earlier match was not archived'

    button('Results').click()
    library = page.locator('details.film-library')
    library.locator(':scope > summary').click()
    games = library.locator('.film-game')
    expect(games).to_have_count(2)
    for team in newer:
        expect(games.first).to_contain_text(team)
    expect(games.last).to_contain_text(opponent)
    expect(games.first).to_contain_text('Round 2')
    expect(games.last).to_contain_text('Round 1')
    if os.getenv('SCREENSHOT_DIR'):
        library.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'], 'replay-archive.png'))

    search = library.get_by_role('searchbox')
    search.fill('No such club')
    expect(games).to_have_count(0)
    search.fill('BRI Round 2')
    expect(games).to_have_count(1)
    expect(games.first).to_contain_text('Round 2')
    search.fill(opponent.lower())
    expect(games).to_have_count(1)
    play = games.locator('button[aria-label^="Play recording"]')
    play.click()
    replay = page.get_by_role('dialog', name='Match replay')
    expect(replay.locator('header')).to_contain_text(f'{home} · {away}')
    replay.get_by_label('Replay plays').select_option('scores')
    timeline = replay.get_by_label('Replay timeline')
    expect(timeline).to_have_attribute('max', str(len(baskets) - 1))
    timeline.press('End')
    expect(replay.locator('.court-hud b')).to_have_text(scores)
    expect(replay.locator('.court-identity strong')).to_have_text(scorer['playerName'])
    expect(replay.locator('.court-outcome p')).to_have_text(' · '.join(tape['lines'][baskets[-1]['index']].split(' · ')[2:]))
    button('Close replay').click()
    expect(play).to_be_focused()

    report_button = games.locator('.game-report-open')
    report_button.click()
    report = page.get_by_role('dialog', name=f'Match report · {home} vs {away}')
    expect(report.get_by_role('table', name='Score by period').locator('tbody td:last-child')).to_have_text(scores)
    expect(report).to_contain_text(scorer['playerName'])
    expect(report.get_by_role('button', name='Watch replay')).to_be_visible()
    button('Close report').click()
    expect(report_button).to_be_focused()
    search.fill('')
    expect(games).to_have_count(2)
    for width in (360, 768, 1440):
        page.set_viewport_size({'width': width, 'height': 980})
        assert library.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), width
    assert not errors, errors
    browser.close()
    print('Two Bristol games, cold save, archive search, original final scoring play and historical report passed.')
