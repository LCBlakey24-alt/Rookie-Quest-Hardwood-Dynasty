"""Verify a closed-window wage deferral through save reload and season rollover."""
import os
from playwright.sync_api import expect, sync_playwright

url = os.environ.get('GAME_URL', 'http://127.0.0.1:8841/')
fixture = os.environ.get('HARDWOOD_DEFERRED_FIXTURE', '/tmp/hw-deferred-career.json')
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto(url)
    page.get_by_role('button', name='Load Game', exact=True).click()
    page.get_by_label('Import a save file').set_input_files(fixture)
    page.get_by_label('Career name').fill('Deferred Wage QA')
    page.get_by_role('button', name='Import and continue').click()
    board = page.get_by_role('button', name='Board & Finance', exact=True)
    action = page.get_by_role('article', name='Board wage action')
    def verify_deferral():
        board.click()
        expect(action).to_contain_text('Wage deadline deferred to next season')
        expect(action).to_contain_text('£120,000')
        expect(action).to_contain_text('The domestic trade window is closed.')
        expect(action.get_by_role('button', name='Open Trade Centre')).to_have_count(0)
        expect(page.get_by_role('list', name='Board correspondence')).to_contain_text('no paid player could be released')
    verify_deferral()
    page.wait_for_function("!document.body.innerText.includes('Saving career…')")
    page.reload()
    page.get_by_role('button', name='Continue', exact=True).click()
    verify_deferral()
    page.get_by_role('button', name='Dashboard', exact=True).click()
    page.get_by_text('Simulation shortcuts', exact=True).click()
    page.get_by_label('Select simulation target').select_option('Season End')
    page.get_by_role('button', name='Simulate To Key Event', exact=True).click()
    rollover = page.get_by_role('button', name='Start Season 2', exact=True)
    expect(rollover).to_be_enabled(timeout=30000)
    rollover.click()
    board.click()
    expect(action).to_contain_text('league game 3 · 3 league games left')
    expect(action).to_contain_text('£120,000')
    assert not errors, errors
    print('Deferral survived reload; retained GM rolled over to Season 2 with the same £120,000 target and a fresh deadline.')
