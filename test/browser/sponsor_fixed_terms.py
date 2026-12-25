"""Actual disposable career: sign after a game, verify full-season minimum,
no early-termination controls or duplicate signing, and persistence on cold reload."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
# Reuse the same gzip-aware selected career reader as the other real browser gates.
scope=Path(__file__).with_name('board_directors.py').read_text().split('with sync_playwright() as pw:')[0]
exec(scope)


with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1440,'height':960},reduced_motion='reduce')
    p.set_default_timeout(90000)
    p.add_init_script('crypto.getRandomValues = values => values.fill(1)')
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(URL)
    button=lambda name,within=p:within.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Quick Sim My Next Game'):
        button(name).click()
    sponsors=p.get_by_role('region',name='Sponsors')
    office=p.get_by_role('region',name='Arena operations')
    def open_sponsors():
        nav=p.get_by_role('navigation',name='Main navigation')
        target=button('Arena Management',nav)
        if not target.is_visible():
            button('Club',nav).click()
        target.click()
        button('Sponsors',office).click()
        expect(sponsors).to_be_visible()
    def fund():
        text=office.locator('header dl').inner_text()
        return int(re.findall(r'£([\d,]+)',text)[0].replace(',',''))
    def book():
        return p.evaluate(READ)['careerHistory']['arenas']['bristol-breakers']['partners']

    open_sponsors()
    card=sponsors.locator('article[data-spot=front]')
    expect(card).to_be_visible()
    term=card.get_by_text(re.compile(r'\d full seasons? \+ remainder'))
    expect(term).to_be_visible()
    season_count=int(re.search(r'\d+',term.inner_text())[0])
    expect(card.get_by_text(f'Season {season_count+1}',exact=True)).to_be_visible()
    signing=int(re.findall(r'£([\d,]+)',card.locator('dd').first.inner_text())[0].replace(',',''))
    before=fund()
    button('Sign',card).click()
    expect(card).to_have_count(0)
    expect(sponsors.get_by_text('Fixed term',exact=True)).to_have_count(1)
    expect(sponsors.get_by_text(f'End of season {season_count+1}',exact=False).first).to_be_visible()
    expect(sponsors.get_by_role('button',name=re.compile('End the deal|End early|to end it'))).to_have_count(0)
    assert fund()==before+signing
    expect(p.get_by_text('Saving career…',exact=True)).to_have_count(0)
    p.wait_for_function(f"async()=>Boolean((await ({READ})()).careerHistory.arenas['bristol-breakers']?.partners?.deals?.length)")
    current=book()
    assert current and current['deals'][0]['agreed']['gamesPlayed']==1
    assert current['deals'][0]['until']==season_count+1
    assert current['deals'][0]['agreed']['signedDay']>0
    p.reload();button('Continue').click();open_sponsors()
    assert fund()==before+signing
    expect(card).to_have_count(0)
    assert book()==current
    assert not errors,errors
    print('Actual browser: late kit contract, full future season(s), no early exit, one signing fee and exact cold persistence verified.',flush=True)
    b.close()
