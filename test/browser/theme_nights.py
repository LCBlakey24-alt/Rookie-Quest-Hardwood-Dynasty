"""Book a local Halloween event via the real club, preserve save, settle once."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
source=Path(__file__).with_name('board_directors.py').read_text().split('with sync_playwright() as pw:')[0]
exec(source)

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    p.set_default_timeout(45000)
    p.add_init_script('crypto.getRandomValues = values => values.fill(1)')
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'))
    button=lambda name,within=p:within.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):
        button(name).click()
        print('Opened '+name,flush=True)
    office=p.get_by_role('region',name='Arena operations')
    def arena():
        nav=p.get_by_role('navigation',name='Main navigation')
        target=button('Arena Management',nav)
        if not target.is_visible():
            button('Club',nav).click()
        target.click()
        button('Event nights',office).click()
    def dashboard():
        nav=p.get_by_role('navigation',name='Main navigation')
        target=button('Dashboard',nav)
        if not target.is_visible():
            button('Front office',nav).click()
        target.click()
    def fund():
        return int(re.findall(r'£([\d,]+)',office.locator('header dl').inner_text())[0].replace(',',''))
    def saved_arena():
        return p.evaluate(READ)['careerHistory']['arenas']['bristol-breakers']
    for _ in range(9):
        arena()
        print(office.get_by_role('region',name='Event nights').inner_text().split('Choose event night')[0],flush=True)
        choices=p.get_by_label('Choose event night')
        if choices.locator('option[value=halloween]').count():
            break
        dashboard()
        button('Quick Sim My Next Game').click()
    else:
        raise AssertionError('Halloween never appeared')
    assert not choices.locator('option[value=thanksgivingUs]').count()
    before=fund()
    choices.select_option('halloween')
    expect(office).to_contain_text('Actual attendance and merchandise uptake vary')
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    button('Book for £4,500').click()
    print('Booked Halloween',flush=True)
    expect(office).to_contain_text('Halloween night booked')
    assert fund()==before-4500
    p.wait_for_function(f"async()=>Boolean((await ({READ})()).careerHistory.arenas['bristol-breakers']?.booking?.event==='halloween')")
    paid=saved_arena()
    p.reload();button('Continue').click();arena()
    print('Reloaded home arena',flush=True)
    expect(office).to_contain_text('Halloween night booked')
    assert saved_arena()==paid and fund()==before-4500
    for _ in range(5):
        dashboard()
        button('Quick Sim My Next Game').click()
        arena()
        last=office.get_by_label('Last arena night')
        if 'Halloween night' in last.inner_text():
            break
    else:
        raise AssertionError('Theme booking did not settle')
    expect(last).to_contain_text('event profit')
    p.wait_for_function(f"async()=>Boolean((await ({READ})()).careerHistory.arenas['bristol-breakers']?.last?.event==='halloween')")
    settled=saved_arena()
    assert 'booking' not in settled
    assert len([r for r in settled['eventHistory'] if r.get('event')=='halloween'])==1
    p.reload();button('Continue').click();arena()
    print('Reloaded home arena',flush=True)
    assert saved_arena()==settled and fund()==settled['balance']
    assert not errors,errors
    print('Actual browser: eligible Halloween booking, £4,500 fee, save roundtrip, settled sales and exact persisted receipt passed.',flush=True)
    b.close()
