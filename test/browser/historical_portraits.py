"""A released shooter's old match keeps the original face and uniform after a kit edit and reload."""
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

    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job', 'Main menu', 'Load Game'):
        button(name).click()
    with page.expect_download() as download:
        button('Export Bristol Breakers').click()
    save = json.loads(Path(download.value.path()).read_bytes())
    save['rngSeed'] = 775
    team = save['selectedTeamState']
    # A temporary cast distinct from the default Bristol faces ensures a stock
    # roster lookup cannot silently pass this test after a player leaves.
    for i, player in enumerate(team['roster']):
        player['appearance'] = dict(version=2, bank=2, faces=3, seed=70420+i, detailSeed=537+i)
    colour = '#3a1144'
    team['kit'] = dict(pattern='tide', away='#fafbfe', strips={'home': {'base': colour, 'wordmark': 'HARBOUR'}})
    page.get_by_label('Import a save file').set_input_files({
        'name': 'players.json', 'mimeType': 'application/json', 'buffer': json.dumps(save).encode()})
    page.get_by_label('Career name').fill('Bristol portraits')
    button('Import and continue').click()

    button('Coach Live').click()
    for _ in range(80):
        if button('View Results').count():
            break
        button('Advance to next period' if button('Advance to next period').count() else 'Play Next Minute').click()
    button('View Results').click()
    chart = page.locator('.result-scorecard details:has(.gm-game-shot-chart)').filter(has_text='Bristol Breakers')
    chart.locator('summary').click()
    selector = chart.get_by_label('Shooter')
    shooters = selector.locator('option').evaluate_all('rows => rows.map(r => r.value)')
    for target in team['roster']:
        if target['id'] not in shooters or target['role'] == 'Starter':
            continue
        selector.select_option(target['id'])
        goals = chart.locator('.shot-film-heading b').first.text_content()
        if int(goals.split('/')[0]) > 0:
            break
    else:
        raise AssertionError('Expected a releasable Bristol player who made a field goal')
    photo = chart.locator('.shot-film-heading .player-portrait')
    key = f"studio-bank2-3-{target['appearance']['seed']}-{target['appearance']['detailSeed']}"

    def assert_identity(portrait):
        expect(portrait).to_have_attribute('data-portrait-key', key)
        expect(portrait).to_have_attribute('data-kit-body', colour)
        expect(portrait).to_have_attribute('data-portrait-age', str(target['age']))
        expect(portrait.locator('image[opacity="1"]')).to_be_attached(timeout=20000)

    assert_identity(photo)
    button('Contracts').click()
    contract = page.locator('.contract-row').filter(has=page.get_by_text(target['name'], exact=True))
    contract.get_by_role('button', name='Release', exact=True).click()
    expect(contract).to_have_count(0)
    button('Dashboard').click()
    editor = page.locator('details.club-kit-preview')
    editor.locator('summary').click()
    button('Edit kits').click()
    button('Restore club designs').click()
    button('Save kits').click()
    expect(editor.get_by_role('status')).to_have_text('Kits saved.')
    page.reload()
    button('Continue').click()
    button('Roster').click()
    expect(page.locator('.roster-row .player-portrait').first).to_be_visible()
    expect(button(target['name'])).to_have_count(0)
    expect(page.locator('.roster-row .player-portrait').first).not_to_have_attribute('data-kit-body', colour)

    button('Results').click()
    chart.locator('summary').click()
    selector.select_option(target['id'])
    assert_identity(photo)
    chart.locator('.shot-film-watch').click()
    replay = page.get_by_role('dialog', name='Match replay')
    expect(replay.locator('.shot-film-stamp')).to_contain_text(target['name'])
    # A blocked attempt focuses the defender. Check the shooter's own first
    # made or missed attempt on the timeline.
    for _ in range(int(replay.get_by_label('Replay timeline').get_attribute('max'))):
        if replay.locator('.court-identity strong').text_content() == target['name']:
            break
        button('Next play').click()
    expect(replay.locator('.court-identity strong')).to_have_text(target['name'])
    expect(replay.locator('.court-identity small')).to_contain_text(target['position'])
    assert_identity(replay.locator('.court-identity .player-portrait'))
    button('Close replay').click()
    assert not errors, errors
    browser.close()
    print('Released player retained the original face, position and shirt on a cold-loaded shot map and replay.')
