"""Take a GM from the first planning meeting to opening day through the real simulation."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':1366,'height':900}, reduced_motion='reduce')
    page.goto(os.getenv('GAME_URL','http://127.0.0.1:3000'))
    def button(label):
        return page.get_by_role('button', name=label, exact=True)
    def office():
        button('Board & Finance').click()
        button('Arena development').click()
    def reload():
        expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
        page.reload()
        button('Continue').click()
        office()
    button('New GM Career').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    shell = page.locator('main.app-shell')
    expect(shell).to_have_attribute('data-venue-grade', '0')  # Bristol open in a sports hall.
    button('Board & Finance').click()
    page.get_by_label('Explore installation level').select_option('4')
    expect(button('Requires community arena')).to_be_disabled()
    button('Arena development').click()
    button('Meet the venue director').click()
    page.get_by_label('Construction proposal').select_option('standard')
    button('Submit for board approval').click()
    project = page.get_by_role('region',name='Arena development')
    expect(project).to_contain_text('Proposal under review')
    reload()
    expect(project).to_contain_text('Proposal under review')
    for _ in range(4):
        button('Dashboard').click()
        button('Quick Sim My Next Game').click()
        office()
        if button('Sign construction contract').is_visible():
            break
    button('Sign construction contract').click()
    expect(project).to_contain_text('Under construction')
    if shot := os.getenv('CONSTRUCTION_SCREENSHOT'):
        page.locator('.venue-office').screenshot(path=shot)
    reload()
    expect(project).to_contain_text('Under construction')
    button('Permanent facilities').click()
    page.get_by_label('Explore installation level').select_option('4')
    expect(button('Requires community arena')).to_be_disabled()
    button('Dashboard').click()
    page.get_by_text('Simulation shortcuts',exact=True).click()
    button('Finish Regular Season').click()
    office()
    expect(project).to_contain_text('Community arena opened on')
    expect(shell).to_have_attribute('data-venue-grade', '1')  # The header backdrop follows the new arena.
    button('Permanent facilities').click()
    page.get_by_label('Explore installation level').select_option('4')
    expect(button('Install for £25,200')).to_be_enabled()
    button('Install for £25,200').click()
    expect(button('Installed')).to_be_disabled()
    reload()
    expect(project).to_contain_text('Community arena opened on')
    expect(shell).to_have_attribute('data-venue-grade', '1')
    browser.close()
    print('Equipment cap, board discussion, approval, contract, construction reload and dated opening passed.')
