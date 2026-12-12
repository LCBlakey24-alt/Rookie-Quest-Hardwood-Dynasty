"""Exercise the retained-GM wage recovery brief using a synthetic pre-season save."""
import os
from playwright.sync_api import expect, sync_playwright

url = os.environ.get('GAME_URL', 'http://127.0.0.1:8841/')
fixture = os.environ.get('HARDWOOD_WAGE_FIXTURE', '/tmp/hw-wage-career.json')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url)
    page.get_by_role('button', name='Load Game', exact=True).click()
    page.get_by_label('Import a save file').set_input_files(fixture)
    page.get_by_label('Career name').fill('Wage Recovery QA')
    page.get_by_role('button', name='Import and continue').click()
    seek = lambda: page.get_by_role('button', name='Board & Finance', exact=True).click()
    seek()
    action = page.get_by_role('article', name='Board wage action')
    expect(action).to_contain_text('league game 3 · 3 league games left')
    suggestion = action.get_by_role('listitem').first.inner_text().split(' · release saves ')[0]
    assert suggestion
    amount = action.locator('strong').inner_text()
    page.get_by_role('button', name='Dashboard', exact=True).click()
    page.get_by_role('button', name='Quick Sim My Next Game', exact=True).click()
    seek()
    expect(action).to_contain_text('league game 3 · 2 league games left')
    page.wait_for_function("!document.body.innerText.includes('Saving career…')")
    page.reload()
    page.get_by_role('button', name='Continue', exact=True).click()
    seek()
    expect(action).to_contain_text('league game 3 · 2 league games left')
    action.get_by_role('button', name='Review contracts').click()
    target = page.locator('.box-score-row').filter(has=page.get_by_text(suggestion, exact=True))
    target.get_by_role('button', name='Release', exact=True).click()
    seek()
    expect(action).to_contain_text('Payroll recovery cleared.')
    expect(page.get_by_role('list', name='Board correspondence')).to_contain_text('inside the board ceiling by the deadline')
    page.wait_for_function("!document.body.innerText.includes('Saving career…')")
    page.reload()
    page.get_by_role('button', name='Continue', exact=True).click()
    seek()
    expect(action).to_contain_text('Payroll recovery cleared.')
    assert not errors, errors
    print(f'Wage action: {amount} savings target; deadline stayed game 3 across reload; legal roster release cleared the notice and praise survived reopen.')
