"""Sponsor cards must not grow as the other offers get signed; density responds to mirrored laptop/TV screens."""
import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce');p.set_default_timeout(60000)
    p.add_init_script('crypto.getRandomValues = values => values.fill(1)')
    p.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'),wait_until='domcontentloaded')
    button=lambda name:p.get_by_role('button',name=name,exact=True)
    button('Settings').click();button('TV').click();button('Back to main menu').click();button('New GM Career').click(); button('Confirm manager profile').click();button('View club offer: Bristol Breakers').click();button('Accept job').click()
    nav=p.get_by_role('navigation',name='Main navigation');nav.get_by_role('button',name='Board & Finance',exact=True).click()
    office=p.get_by_role('region',name='Arena operations');office.get_by_role('button',name='Sponsors',exact=True).click()
    sponsors=p.get_by_role('region',name='Sponsors');cards=sponsors.locator('.partner-offers article');expect(cards).to_have_count(3)
    last=sponsors.locator('article[data-spot=replays]');before=last.bounding_box();pic_before=last.locator('.partner-picture').bounding_box();root=p.evaluate('getComputedStyle(document.documentElement).fontSize')
    print('TV root',root,'before',before['width'],pic_before['height'],flush=True)
    for spot in ('front','centre'):
        sponsors.locator(f'article[data-spot={spot}]').get_by_role('button',name='Sign',exact=True).click()
    expect(cards).to_have_count(1);after=last.bounding_box();pic_after=last.locator('.partner-picture').bounding_box()
    print('after',after['width'],pic_after['height'],'height',after['height'],flush=True)
    assert after['width']<=before['width']+3 and pic_after['height']<=pic_before['height']+3 and pic_after['height']<=185, (before,after,pic_after)
    assert float(root.removesuffix('px'))<=16,root
    p.set_viewport_size({'width':1024,'height':600});assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    last.scroll_into_view_if_needed();expect(last.get_by_role('button',name='Sign',exact=True)).to_be_visible();sponsor=last.locator('.partner-picture').bounding_box();assert sponsor['height']<=185,sponsor
    p.reload(wait_until='domcontentloaded');button('Settings').click();button('Standard').first.click();button('Back to main menu').click();button('Continue').click();assert float(p.evaluate('getComputedStyle(document.documentElement).fontSize').removesuffix('px'))<=13.5
    print('Compact Standard/TV and stable remaining sponsor tile verified.',flush=True);b.close()
