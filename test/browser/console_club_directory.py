"""Console preview paginates clubs and preserves the return focus on laptop/TV screens."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    for width,height in [(1280,720),(1920,1080),(1024,600)]:
        page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce')
        page.set_default_timeout(60000)
        errors=[];page.on('pageerror',lambda error: errors.append(str(error)))
        page.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'),wait_until='domcontentloaded')
        button=lambda name: page.get_by_role('button',name=name,exact=True)
        button('Settings').click();button('Console').click();button('Back to main menu').click();button('New GM Career').click(); button('Confirm manager profile').click()
        league=page.get_by_role('combobox',name='Choose a league');expect(league).to_be_focused()
        offers=page.locator('[data-club-offer]')
        count=offers.count();assert count in (3,6),(width,height,count)
        def fit():
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
            assert page.evaluate('document.documentElement.scrollHeight <= innerHeight + 1'),page.evaluate('({height:document.documentElement.scrollHeight, viewport:innerHeight})')
            expect(offers.last).to_be_in_viewport()
        fit()
        league.select_option('NABL');fit()
        seen=[]
        while True:
            seen.extend(offers.evaluate_all('els=>els.map(el=>el.getAttribute("aria-label"))'))
            if button('Next page').is_disabled():break
            button('Next page').press('Enter');expect(offers.first).to_be_focused();fit()
        assert len(seen)==30 and len(set(seen))==30,seen
        last=offers.last;name=last.get_attribute('aria-label').removeprefix('View club offer: ');last.press('Enter')
        expect(page.get_by_role('heading',name=name,exact=True)).to_be_visible()
        button('Back to clubs').press('Enter');expect(last).to_be_focused();fit()
        search=page.get_by_role('searchbox',name='Search all clubs');search.fill('orlando');expect(offers).to_have_count(1);fit()
        search.press('ArrowDown');expect(button('View club offer: Orlando Comets')).to_be_focused()
        assert not errors,errors
        page.close();print(f'{width}x{height}: 30 NABL clubs across pages, no directory scrolling, search and offer return passed.',flush=True)
    browser.close()
