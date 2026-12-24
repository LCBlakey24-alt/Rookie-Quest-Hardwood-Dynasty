"""Physical profile on desktop/landscape, full club data and external scouting fog."""
import os, re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    for w,h,mobile in [(1280,720,False),(915,412,True)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=mobile,has_touch=mobile,reduced_motion='reduce')
        p.set_default_timeout(60000)
        errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(os.getenv('GAME_URL','http://127.0.0.1:4237'),wait_until='domcontentloaded')
        button=lambda n:p.get_by_role('button',name=n,exact=True)
        for n in ['New GM Career','View club offer: Bristol Breakers','Accept job']:button(n).click()
        def nav(name):
            if mobile:button('Career menu').click()
            p.get_by_role('navigation',name='Main navigation').get_by_role('button',name=name,exact=True).click()
        nav('Roster');p.locator('[data-profile-player]').first.click()
        expect(p.locator('.gm-profile-back')).to_be_visible()
        expect(p.locator('.gm-profile-identity')).to_contain_text(re.compile(r'\d+ cm · \d+ kg'))
        button('Attributes').click();button('Measurements').click()
        group=p.get_by_label('Physical measurements')
        expect(group).to_contain_text('Hand length')
        expect(group).to_contain_text('Foot length')
        expect(group).to_contain_text('Athleticism')
        expect(group).not_to_contain_text('Unknown')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if os.getenv('PHYSICAL_EVIDENCE'):
            p.screenshot(path=str(Path(os.environ['PHYSICAL_EVIDENCE'])/f'physical-own-{w}.png'))
        button('Back to roster').click()
        nav('Transfer market');button('All Players').click()
        directory=p.get_by_role('region',name='World player directory')
        directory.get_by_role('searchbox',name='Search player').fill('Dante Vale')
        button('Dante Vale').click()
        profile=p.get_by_role('dialog',name='Player profile')
        expect(profile).to_be_visible()
        profile.locator('summary',has_text='Physical profile & athleticism').click()
        panel=profile.locator('details.world-profile-measurements').filter(has=profile.locator('summary',has_text='Physical profile & athleticism'))
        expect(panel).to_contain_text('Club measurements')
        expect(panel).not_to_contain_text('Unknown')
        assert profile.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        button('Back to previous screen').click()
        directory.get_by_role('searchbox',name='Search player').fill('')
        directory.get_by_role('combobox',name='Country').select_option('United States')
        directory.locator('.world-player-link').first.click()
        profile.locator('summary',has_text='Physical profile & athleticism').click()
        expect(panel).to_contain_text('Unknown')
        expect(panel).not_to_contain_text('Club measurements')
        assert profile.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        if os.getenv('PHYSICAL_EVIDENCE'):
            panel.scroll_into_view_if_needed()
            p.screenshot(path=str(Path(os.environ['PHYSICAL_EVIDENCE'])/f'physical-scouting-{w}.png'))
        assert not errors,errors
        print(f'{w}x{h}: exact own physical profile, external fog, no horizontal clipping',flush=True)
        p.close()
    b.close()
