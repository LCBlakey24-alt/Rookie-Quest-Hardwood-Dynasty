"""Check the Contracts forecast on a disposable club, including a renewal and reload."""
import os
from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1366, 'height': 768}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173/'))

    def click(name):
        page.get_by_role('button', name=name, exact=True).click()

    click('New GM Career'); click('Confirm manager profile')
    click('View club offer: Bristol Breakers')
    click('Accept job')
    click('Contracts')
    panel = page.get_by_role('article', name='Next season payroll')
    target = panel.get_by_label('Squad target')
    expect(target).to_have_value('10')
    expect(panel.locator('dd')).to_have_text(['9 players', '£1,554,000', '£212,000', '£212,000'])
    page.set_viewport_size({'width': 375, 'height': 812})
    target.select_option('12')
    expect(panel).to_contain_text('3 more to reach 12')
    expect(panel).to_contain_text('£70,666')
    assert panel.evaluate('el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth')
    page.set_viewport_size({'width': 1366, 'height': 768})
    page.locator('.contract-row').filter(has_text='Ruben Scott').get_by_role('button', name='Renew').click()
    expect(panel.locator('dd')).to_have_text(['10 players', '£1,619,000', '£147,000', '£73,500'])
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    click('Continue')
    click('Contracts')
    expect(target).to_have_value('10')
    expect(panel.locator('dd')).to_have_text(['10 players', '£1,619,000', '£147,000', '—'])
    click('Settings')
    page.get_by_role('combobox', name='Currency', exact=True).select_option('USD')
    click('Done')
    expect(panel).to_contain_text('$2,023,750')
    click('Browse free agents')
    expect(page.get_by_role('heading', name='Available players')).to_be_visible()
    assert not errors, errors
    print('Payroll planning, renewal, reload, currency and market navigation passed.')
    browser.close()
