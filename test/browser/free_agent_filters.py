"""Check free-agent filter controls on an actual career screen."""
import os
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    p.set_default_timeout(60000)
    errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(os.getenv('GAME_URL','http://127.0.0.1:4255'),wait_until='domcontentloaded')
    btn=lambda name:p.get_by_role('button',name=name,exact=True)
    for n in ['New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job']:btn(n).click()
    nav=p.get_by_role('navigation',name='Main navigation')
    expect(nav).to_be_visible()
    expect(nav.get_by_role('button',name='Dashboard',exact=True)).to_have_attribute('aria-current','page')
    expect(nav.get_by_role('button',name='Front office',exact=True)).to_have_attribute('aria-expanded','true')
    recruitment=nav.get_by_role('button',name='Recruitment',exact=True)
    if recruitment.get_attribute('aria-expanded')=='false':recruitment.click()
    expect(recruitment).to_have_attribute('aria-expanded','true')
    nav.get_by_role('button',name='Free Agents',exact=True).click()
    btn('More filters').click()
    form=p.locator('.recruitment-market-search')
    expect(form).to_be_visible()
    form.get_by_label('Minimum age').select_option('24')
    form.get_by_label('Maximum age').select_option('28')
    form.get_by_label('Position').select_option('PG')
    form.get_by_label('Scouted playing style').select_option('unknown')
    form.get_by_label('Sort free agents').select_option('scouted')
    btn('Show filtered players').click()
    for text in p.locator('.free-agent-info').all_text_contents():
        assert 'PG' in text and 'Unknown playing style' in text
        age=int(text.split('Age ')[1].split(' ')[0]);assert 24<=age<=28
    expect(p.get_by_text('Most scouted first',exact=True)).to_be_visible()
    btn('More filters').click()
    form.get_by_label('Can afford and register (opening terms)').check()
    btn('Clear filters').click()
    expect(form.get_by_label('Minimum age')).to_have_value('')
    expect(form.get_by_label('Position')).to_have_value('All')
    expect(form.get_by_label('Sort free agents')).to_have_value('name')
    assert not errors,errors
    print('Free agent age, position, observed style, affordability, coverage sort and reset controls passed in Chromium.')
    b.close()
