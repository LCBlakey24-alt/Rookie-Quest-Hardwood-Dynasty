"""New club navigation points to the existing dated venue system and kit panel."""
import os
from playwright.sync_api import expect,sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
    page.set_default_timeout(30000);errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(os.environ.get('GAME_URL','http://127.0.0.1:4268/'))
    def button(name):return page.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Arena Management'):button(name).click()
    expect(page.get_by_role('heading',name='Arena Management',exact=True)).to_be_visible()
    expect(page.locator('.venue-office > header')).to_have_attribute('data-venue-grade','0')
    button('Arena development').click()
    button('Meet the venue director').click()
    page.get_by_label('Construction proposal').select_option('standard')
    button('Submit for board approval').click()
    expect(page.get_by_role('region',name='Arena development')).to_contain_text('Proposal under review')
    button('Club kits').click()
    expect(page.get_by_role('group',name='Arena Management tabs').get_by_role('button',name='Club kits')).to_have_attribute('aria-pressed','true')
    button('Arena & facilities').click()
    button('Arena development').click()
    expect(page.get_by_role('region',name='Arena development')).to_contain_text('Proposal under review')
    assert not errors,errors
    browser.close()
    print('Dedicated arena navigation, actual dated construction proposal and kit access verified.')
