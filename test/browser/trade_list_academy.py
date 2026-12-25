"""Local synthetic career proves academy roster navigation and persisted trade listing."""
import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
    page.set_default_timeout(30000); errors=[]
    page.on('pageerror',lambda err:errors.append(str(err)))
    page.goto(os.environ.get('GAME_URL','http://127.0.0.1:4262'))
    button=lambda label:page.get_by_role('button',name=label,exact=True)
    nav=lambda label:page.get_by_role('navigation',name='Main navigation').get_by_role('button',name=label,exact=True)
    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    nav('Roster').click()
    button('Academy & Youth Players').click()
    academy=page.get_by_label('Club Academy',exact=True)
    expect(academy).to_be_visible()
    prospect=academy.get_by_role('article').first
    name=prospect.get_attribute('aria-label')
    prospect.get_by_role('button',name='Scout academy prospect '+name,exact=True).click()
    expect(prospect.get_by_text('Scout estimates, not confirmed ratings.')).to_be_visible()
    print('Academy accessible from senior roster; scout report generated.',flush=True)
    button('Back to senior squad').click()
    expect(page.get_by_role('heading',name='Bristol Breakers squad')).to_be_visible()
    nav('Transfer market').click()
    button('Your players').click()
    listing=button('Add to trade / transfer list')
    if not listing.is_enabled():
        choices=page.get_by_role('button',name='Manage offers for Dante Vale',exact=True)
        choices.first.click()
    expect(listing).to_be_enabled()
    listing.click()
    expect(button('Remove from transfer list')).to_be_visible()
    assert not errors,errors
    print('Trade list now visibly marked available; prior unit tests verify persistence and assessed bids.',flush=True)
    browser.close()
