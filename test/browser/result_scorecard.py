"""Compare report values to the saved result, including overtime and older career records."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = os.environ.get('GAME_URL', 'http://127.0.0.1:4173')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    button('Quick Sim My Next Game').click()
    button('Results').click()
    board = page.get_by_role('region', name='Final score', exact=True)
    expect(board).to_be_visible()
    recap = page.get_by_role('article').filter(has=page.get_by_role('heading', name='Play-by-play recap'))
    expect(recap.get_by_role('button', name='Replay recap')).to_be_visible()
    expect(recap.get_by_role('button', name='Next', exact=True)).to_be_disabled()
    recap.get_by_role('button', name='Previous').click()
    expect(recap.get_by_role('button', name='Resume Feed')).to_be_visible()
    recap.get_by_role('button', name='Next', exact=True).click()
    expect(recap.get_by_role('button', name='Replay recap')).to_be_visible()
    for label, target in [('Scoring breakdown', 'report-scoring'), ('Staff reviews', 'report-staff'), ('Player box scores', 'report-box')]:
        page.get_by_role('link', name=label, exact=True).click()
        expect(page.locator('#' + target)).to_be_focused()
        assert page.locator('#' + target).evaluate("e => e.getBoundingClientRect().top >= 0")
    button('Main menu').click()
    button('Load Game').click()
    with page.expect_download() as download:
        button('Export Bristol Breakers').click()
    save = json.loads(Path(download.value.path()).read_bytes())
    game = next(row for row in reversed(save['results']) if save['selectedTeamId'] in (row['homeTeamId'], row['awayTeamId']))
    button('Open Bristol Breakers').click()
    button('Results').click()
    table = page.get_by_role('table', name='Score by period')
    for index, side in enumerate(('home', 'away')):
        values = [row[side + 'Score'] for row in game['quarterScores'] + game.get('overtimePeriods', [])]
        expected = list(map(str, [*values, game[side + 'Score']]))
        assert table.locator('tbody tr').nth(index).get_by_role('cell').all_inner_texts() == expected
        scorers = game[side + 'BoxScore']
        top = max(player['points'] for player in scorers)
        team_lead = page.locator('.result-scoring-leader').nth(index)
        for player in scorers:
            if player['points'] == top:
                expect(team_lead).to_contain_text(player['playerName'])
        assert team_lead.locator('b').inner_text() == str(top)

    def restore(name):
        button('Main menu').click()
        button('Load Game').click()
        page.get_by_label('Import a save file').set_input_files({
            'name': 'report.json', 'mimeType': 'application/json', 'buffer': json.dumps(save).encode()})
        page.get_by_label('Career name').fill(name)
        button('Import and continue').click()
        button('Results').click()
        expect(board).to_be_visible()

    # Exercise the rare playoff-style double overtime and a tied scoring lead.
    game.update(homeScore=113, awayScore=110, winnerTeamId=game['homeTeamId'],
                quarterScores=[dict(homeScore=25, awayScore=25) for _ in range(4)],
                overtimePeriods=[dict(homeScore=5, awayScore=5), dict(homeScore=8, awayScore=5)])
    for player in game['homeBoxScore']:
        player['points'] = 0
    for player in game['homeBoxScore'][:2]:
        player['points'] = 24
    restore('Extra time')
    expect(board).to_contain_text('2OT')
    assert table.get_by_role('columnheader').all_text_contents()[-3:] == ['OT1', 'OT2', 'Final']
    for player in game['homeBoxScore'][:2]:
        expect(page.locator('.result-scoring-leader').first).to_contain_text(player['playerName'])

    button('Settings').click()
    page.get_by_role('combobox', name='Text size', exact=True).select_option('200')
    page.keyboard.press('Escape')
    page.set_viewport_size({'width': 360, 'height': 800})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Report overflows phone at 200%'
    page.get_by_role('link', name='Player box scores').click()
    expect(page.locator('#report-box')).to_be_focused()
    page.set_viewport_size({'width': 1280, 'height': 800})
    button('Settings').click()
    page.get_by_role('combobox', name='Text size', exact=True).select_option('100')
    page.keyboard.press('Escape')

    # A historical result can have half scores and combined overtime only.
    game.pop('quarterScores')
    game.pop('overtimePeriods')
    game['overtime'] = dict(homeScore=13, awayScore=10, homeBoxScore=[], awayBoxScore=[])
    for key in ('firstHalf', 'secondHalf'):
        game[key] = dict(homeScore=50, awayScore=50, homeBoxScore=[], awayBoxScore=[])
    for key in ('homeBoxScore', 'awayBoxScore'):
        game.pop(key)
    restore('Archived halftime record')
    assert table.get_by_role('columnheader').all_text_contents() == ['Club', 'H1', 'H2', 'OT', 'Final']
    expect(page.get_by_role('heading', name='Leading scorers')).to_have_count(0)
    expect(page.get_by_text('Recorded performers', exact=True)).to_have_count(2)
    for key in ('firstHalf', 'secondHalf', 'overtime'):
        game.pop(key)
    restore('Archived final only')
    expect(table).to_have_count(0)
    expect(board).to_contain_text('113')
    for width in (360, 390):
        page.set_viewport_size({'width':width, 'height':800})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert not errors, errors
    browser.close()
    print('Saved totals, report links, two overtimes, tied scorers and historical partial reports passed.')
