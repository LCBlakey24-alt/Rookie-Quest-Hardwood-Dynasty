"""Special ability badge cards on desktop and landscape phone."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    for w,h,mobile in [(1280,720,False),(915,412,True)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=mobile,has_touch=mobile,reduced_motion='reduce')
        p.set_default_timeout(60000)
        errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(os.getenv('GAME_URL','http://127.0.0.1:4241'),wait_until='domcontentloaded')
        button=lambda n:p.get_by_role('button',name=n,exact=True)
        for n in ['New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job']:button(n).click()
        if mobile:button('Career menu').click()
        p.get_by_role('navigation',name='Main navigation').get_by_role('button',name='Roster',exact=True).click()
        p.locator('[data-profile-player]').first.click()
        button('Badges').click()
        group=p.get_by_role('region',name='Special ability badges')
        for name in ['Spot-up Shooter','Shot Creator','Posterizer','Rim Protector']:
            expect(group.get_by_role('heading',name=name)).to_be_visible()
            expect(group.get_by_role('progressbar',name=name+' progress')).to_have_attribute('value','0')
        expect(group).to_contain_text('Improve one targeted training skill')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if mobile:
            assert len({round(card.bounding_box()['y']) for card in group.locator('.gm-ability-card').all()})==1
        if os.getenv('BADGE_EVIDENCE'):
            group.scroll_into_view_if_needed()
            p.screenshot(path=str(Path(os.environ['BADGE_EVIDENCE'])/f'badges-{w}.png'))
        assert not errors,errors
        print(f'{w}x{h}: all four badge cards and progress visible, no horizontal clipping',flush=True)
        p.close()
    b.close()
