"""Verify the opening standings and distinguish a quick result from an archived live game."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    page.goto(os.environ.get('GAME_URL', 'http://127.0.0.1:4173'))
    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    expect(page.locator('#match-day-label')).to_contain_text('Next game')
    button('League').click()
    expect(page.get_by_text('Unranked', exact=True)).to_be_visible()
    expect(page.get_by_role('table', name='BSBL regular season standings').locator('tbody tr').first.locator('td').first).to_have_text('—')
    expect(page.get_by_text('Provisional', exact=True)).to_have_count(0)
    button('Playoffs').click()
    expect(page.get_by_role('heading', name='Playoffs begin after the regular season')).to_be_visible()
    expect(page.get_by_role('heading', name='Projected qualifiers')).to_have_count(0)
    button('Dashboard').click()
    button('Quick Sim My Next Game').click()
    button('Quick Sim My Next Game').click()
    button('Main menu').click()
    button('Load Game').click()
    with page.expect_download() as download:
        button('Export Bristol Breakers').click()
    save = json.loads(Path(download.value.path()).read_bytes())
    games = [game for game in save['results'] if save['selectedTeamId'] in (game['homeTeamId'], game['awayTeamId'])]
    assert len(games) == 2, games
    games[0]['liveReplay'] = {'periods': 4, 'lines': ['Q4 0:01 Prior coached game event']}
    games[1]['playByPlay'] = ['Current quick sim event']
    page.get_by_label('Import a save file').set_input_files({
        'name': 'report.json', 'mimeType': 'application/json', 'buffer': json.dumps(save).encode()
    })
    page.get_by_label('Career name').fill('Recap regression')
    button('Import and continue').click()
    button('Results').click()
    expect(page.get_by_role('heading', name='Play-by-play recap', exact=True)).to_be_visible()
    expect(page.get_by_text('Current quick sim event', exact=True)).to_be_visible()
    archive = page.locator('summary').filter(has_text='Last coached game')
    expect(archive).to_be_visible()
    expect(page.get_by_text('Prior coached game event', exact=False)).to_be_hidden()
    archive.click()
    expect(page.get_by_text('Prior coached game event', exact=False)).to_be_visible()
    expect(page.get_by_text('Current quick sim event', exact=True)).to_be_visible()
    browser.close()
    print('Opening standings, playoff projection and separate archived live replay verified.')
