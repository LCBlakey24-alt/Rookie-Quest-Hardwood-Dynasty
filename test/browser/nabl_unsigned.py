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
    right_row = page.get_by_role('listitem').filter(has=button('Sign ' + player['name']))
    # The signing action sits beside the player's line. It does not span the panel.
    assert button('Sign ' + player['name']).bounding_box()['width'] < 400, button('Sign ' + player['name']).bounding_box()
    portrait = right_row.locator('svg.player-portrait')
    expect(portrait).to_be_visible()
    face = [portrait.get_attribute(key) for key in ('data-face-recipe', 'data-face-detail')]
    expect(portrait.locator('text')).to_have_count(0)
    # A very fast checkpoint can finish before the next Playwright call. Inspect
    # the first rendered state that acknowledges signing, then wait for completion.
    page.evaluate("""() => {
        const rights = [...document.querySelectorAll('h3')].find(h => h.textContent === 'Unsigned draft rights');
        const observer = new MutationObserver(() => {
            if (rights.isConnected) return;
            window.signingShowedSave = [...document.querySelectorAll('[role="status"]')]
                .some(status => status.textContent === 'Saving career…');
            observer.disconnect();
        });
        observer.observe(document.body, {childList: true, subtree: true});
    }""")
    button('Sign ' + player['name']).click()
    expect(page.get_by_role('heading', name='Unsigned draft rights')).to_have_count(0)
    assert page.evaluate('window.signingShowedSave'), 'The signing appeared before the save indicator'
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    expect(page.locator('.save-status[role=alert]')).to_have_count(0)
    page.reload()
    button('Continue').click()
    button('Draft Room').click()
    expect(button('Sign ' + player['name'])).to_have_count(0)
    button('Roster').click()
    signed = button(player['name']).locator('svg.player-portrait')
    expect(signed).to_be_visible()
    assert [signed.get_attribute(key) for key in ('data-face-recipe', 'data-face-detail')] == face
    expect(signed.locator('text')).to_have_count(1)
    assert not errors, errors
    print('Draft Room shows the aged player; signing survives reload in Roster.')
