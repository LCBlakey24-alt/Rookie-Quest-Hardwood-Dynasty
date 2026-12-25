"""Narrow browser acceptance test. CHROMIUM_PATH and GAME_URL can point at a public or local build."""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8897/')

def layout(page):
    return page.evaluate("""() => ({
      width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth,
      overflow: getComputedStyle(document.body).overflowY
    })""")

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    for width in (360, 412):
        device = pw.devices['Galaxy S9+'].copy()
        device['viewport'] = {'width': width, 'height': 800}
        device['screen'] = device['viewport'].copy()
        context = browser.new_context(**device)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        page.get_by_role('button', name='New GM Career', exact=True).tap(); page.get_by_role('button', name='Confirm manager profile', exact=True).tap()
        assert layout(page)['overflow'] == 'auto', layout(page)
        assert layout(page)['scrollWidth'] == width
        page.get_by_role('button', name='View club offer: Bristol Breakers').tap()
        assert layout(page)['overflow'] == 'auto'
        page.get_by_label('Career name').fill(f'Bristol mobile {width}')
        page.get_by_role('button', name='Accept job', exact=True).tap()
        expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible()
        nav = page.get_by_role('navigation', name='Main navigation')
        expect(nav).not_to_be_visible()
        assert layout(page)['scrollWidth'] == width
        quick = page.get_by_role('button', name='Quick Sim My Next Game', exact=True)
        box = quick.bounding_box()
        assert box['height'] >= 44 and box['x'] >= 0 and box['x'] + box['width'] <= width + 1
        assert box['y'] + box['height'] <= layout(page)['height'], box
        page.get_by_role('button', name='Career menu', exact=True).tap()
        expect(nav).to_be_visible()
        page.get_by_role('button', name='Tactics', exact=True).tap()
        page.get_by_role('button', name='Manual minutes', exact=True).tap()
        expect(nav).not_to_be_visible()
        expect(page.get_by_text('Bench Rotation', exact=True)).to_be_visible()
        minutes = page.get_by_role('spinbutton', name='Dante Vale expected minutes')
        minutes.tap()
        bounds = minutes.bounding_box()
        assert bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= width + 1, bounds
        assert bounds['height'] >= 44, bounds
        minutes.fill('27')
        expect(minutes).to_have_value('27')
        assert layout(page)['scrollWidth'] == width
        page.get_by_role('button', name='Career menu', exact=True).tap()
        page.get_by_role('button', name='Dashboard', exact=True).tap()
        quick.tap()
        expect(page.get_by_text('Glasgow Giants vs Bristol Breakers', exact=False)).not_to_be_visible()
        page.reload()
        expect(page.get_by_text(f'Bristol mobile {width}', exact=True)).to_be_visible()
        page.get_by_role('button', name='Continue', exact=True).tap()
        page.get_by_role('button', name='Coach Live', exact=True).tap()
        expect(page.get_by_role('heading', name='Q1', exact=True)).to_be_visible()
        page.get_by_role('button', name='Play Next Minute', exact=True).tap()
        page.get_by_role('combobox', name='Pace', exact=True).select_option('Fast')
        assert layout(page)['scrollWidth'] == width
        assert not errors, errors
        print(f'{width}px Android touch: menu, job, tactics, first match, saved career, live minute and pace passed.', flush=True)
        context.close()

    page = browser.new_page(viewport={'width':1280,'height':720})
    page.goto(URL)
    page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
    page.get_by_role('button', name='View club offer: Bristol Breakers').click()
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.get_by_role('navigation', name='Main navigation')).to_be_visible()
    expect(page.get_by_role('button', name='Career menu', exact=True)).not_to_be_visible()
    expect(page.get_by_role('button', name='Quick Sim My Next Game', exact=True)).to_be_visible()
    print('1280×720 desktop retains the original sidebar and match controls.', flush=True)
