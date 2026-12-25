"""Compare opening club budgets and verify the same live allowance after signing on."""
import os
from playwright.sync_api import expect, sync_playwright

url = os.environ.get('GAME_URL', 'http://127.0.0.1:8841/')
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
    offer = page.get_by_role('region', name='Club offer', exact=True)
    for club, limit in [('Nottingham Outlaws', '£1,656,000'), ('London Lionsgate', '£2,074,000')]:
        page.get_by_role('button', name=f'View club offer: {club}', exact=True).click()
        expect(offer).to_contain_text(limit)
        page.get_by_role('button', name='Back to clubs', exact=True).click()

    page.get_by_role('button', name='NABL · US & Canada', exact=True).click()
    page.get_by_role('button', name='View club offer: Chicago Railhawks', exact=True).click()
    expect(offer).to_contain_text('$3,347,500')
    expect(offer).to_contain_text('$962,500 / yr')
    page.get_by_role('button', name='Accept job', exact=True).click()
    board = page.get_by_role('button', name='Board & Finance', exact=True)
    board.click()
    budget = page.get_by_role('article', name='Player payroll budget')
    expect(budget).to_contain_text('Annual player budget: $3,347,500')
    expect(budget).to_contain_text('$962,500 available per year')

    def check_offer_limit():
        page.get_by_role('button', name='Contract Offers', exact=True).click()
        options = page.get_by_role('combobox', name='Free agent')
        values = options.locator('option').evaluate_all('(items) => items.map(x => x.value).filter(Boolean)')
        assert values
        options.select_option(values[0])
        salary = page.get_by_label('Annual salary ($)')
        send = page.get_by_role('button', name='Send contract offer')
        salary.fill('963750')
        expect(page.get_by_text('Board blocks wages above the signing limit', exact=False)).to_be_visible()
        expect(send).to_be_disabled()
        salary.fill('962500')
        expect(page.get_by_text('$3,347,500 of $3,347,500', exact=False)).to_be_visible()
        expect(send).to_be_enabled()

    check_offer_limit()
    page.wait_for_function("!document.body.innerText.includes('Saving career…')")
    page.reload()
    page.get_by_role('button', name='Continue', exact=True).click()
    board.click()
    expect(budget).to_contain_text('Annual player budget: $3,347,500')
    check_offer_limit()
    assert not errors, errors
    print('Compared three job offers; Chicago’s $3,347,500 cap and exact offer boundary match the live save after reload.')
