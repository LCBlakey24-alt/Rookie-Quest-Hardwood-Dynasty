"""Browser regression: import the aged rookie fixture from nabl-draft-roster.test.mjs."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

fixture = Path(os.environ['HARDWOOD_ROOKIE_FIXTURE'])
with fixture.open() as file:
    right = json.load(file)['careerHistory']['nablRookieRights'][0]
player = right['player']

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:8831/'))
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    button('Load Game').click()
    page.get_by_label('Import a save file').set_input_files(fixture)
    page.get_by_label('Career name').fill('Unsigned rookie QA')
    button('Import and continue').click()
    button('Draft Room').click()
    expect(page.get_by_text(f"{player['name']} · Age {player['age'] + 3}", exact=False)).to_be_visible()
    button('Sign ' + player['name']).click()
    expect(page.get_by_role('heading', name='Unsigned draft rights')).to_have_count(0)
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    button('Draft Room').click()
    expect(button('Sign ' + player['name'])).to_have_count(0)
    button('Roster').click()
    expect(page.get_by_text(player['name'], exact=True)).to_be_visible()
    assert not errors, errors
    print('Draft Room shows the aged player; signing survives reload in Roster.')
