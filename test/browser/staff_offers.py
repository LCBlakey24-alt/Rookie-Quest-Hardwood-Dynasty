"""Playwright regression: a Bristol physio requests security, then works as an actual scout."""
import os, re
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:8831/')
READ = """() => new Promise((resolve, reject) => {
 const open = indexedDB.open('hardwood-dynasty-careers');
 open.onerror = () => reject(open.error);
 open.onsuccess = () => {
   const db = open.result, tx = db.transaction(['careers', 'selection']);
   tx.onerror = () => reject(tx.error);
   const current = tx.objectStore('selection').get('current');
   current.onsuccess = () => {
     const row = tx.objectStore('careers').get(current.result);
     tx.oncomplete = () => { db.close(); resolve(row.result?.latest); };
   };
 };
}).then(async raw => {
 if (!raw) throw Error('No selected career snapshot');
 const prefix = 'hardwood-gzip-v1:';
 if (!raw.startsWith(prefix)) return JSON.parse(raw);
 const stream = new Blob([Uint8Array.from(atob(raw.slice(prefix.length)), c => c.charCodeAt(0))])
   .stream().pipeThrough(new DecompressionStream('gzip'));
 return JSON.parse(await new Response(stream).text());
})"""

def button(page, label):
    return page.get_by_role('button', name=label, exact=True)

def wait_save(page):
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)

def route(page,group,name):
    nav=page.get_by_role('navigation',name='Main navigation')
    toggle=nav.get_by_role('button',name=group,exact=True)
    if toggle.get_attribute('aria-expanded')=='false': toggle.click()
    nav.get_by_role('button',name=name,exact=True).click()

def open_market(page):
    route(page,'Club','Staff')
    button(page,'Staff Recruitment').click()
    return page.get_by_role('region',name='Staff Recruitment',exact=True)

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    page=browser.new_page(viewport={'width':1280,'height':720})
    page.set_default_timeout(12000)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto(URL)
    button(page,'New GM Career').click(); button(page,'Confirm manager profile').click()
    button(page,'View club offer: Bristol Breakers').click()
    button(page,'Accept job').click()
    market=open_market(page)
    market.get_by_label('Search staff').fill('Elin Morgan')
    row=market.get_by_role('row').filter(has_text='Elin Morgan')
    expect(row.get_by_role('cell',name='87 · Elite',exact=True)).to_be_visible()
    button(page,'Make offer to Elin Morgan').click()
    editor=page.get_by_role('article',name='Staff contract offer',exact=True)
    editor.get_by_label('Offered job',exact=True).select_option('Recruitment Scout')
    expect(editor.get_by_text('81/100 fit · Advanced',exact=True)).to_be_visible()
    expect(editor).to_contain_text('Indicative opening demand for this job:')
    editor.get_by_label('Offered annual wage (£)',exact=True).fill('18000')
    editor.get_by_label('Contract term',exact=True).select_option('1')
    button(page,'Submit staff offer').click()
    expect(editor.get_by_role('status')).to_contain_text('Elin Morgan: Counter')
    expect(editor.get_by_role('status')).to_contain_text('2 seasons')
    wait_save(page)
    before=page.evaluate(READ)
    quoted=before['managerRoutine']['department']['offer']['counter']['salary']
    assert quoted>=18000
    wage=f'£{quoted:,}'
    expect(editor.get_by_role('status')).to_contain_text(f'{wage}/year · 2 seasons')
    assert 'staff-elin-morgan' not in before['managerRoutine']['department']['hires']
    page.reload()
    button(page,'Continue').click()
    market=open_market(page)
    expect(editor.get_by_role('status')).to_contain_text(f'{wage}/year · 2 seasons')
    button(page,'Accept counteroffer and hire').click()
    expect(market.get_by_role('status')).to_contain_text('Elin Morgan joined as Recruitment Scout.')
    wait_save(page)
    page.reload()
    button(page,'Continue').click()
    route(page,'Club','Staff')
    card=page.locator('.staff-card').filter(has=page.get_by_role('button',name='Release Elin Morgan',exact=True))
    expect(card).to_contain_text('Recruitment Scout')
    expect(card).to_contain_text(wage)
    expect(card).to_contain_text('Season 1 through Season 2')
    expect(card).to_contain_text('Primary profession: Physio.')
    route(page,'Recruitment','Free Agents')
    sections=page.get_by_role('navigation',name='Free agent sections')
    if sections.is_visible(): sections.get_by_role('button',name='Academy',exact=True).click()
    expect(page.get_by_label('Academy scout').locator('option[value="staff-elin-morgan"]')).to_have_count(1)
    academy=page.get_by_label('Club Academy',exact=True)
    academy.get_by_label('Academy scout').select_option('staff-elin-morgan')
    prospect=academy.locator('article.box-score-row').first
    prospect.get_by_role('button',name='Scout academy prospect '+prospect.get_attribute('aria-label'),exact=True).click()
    expect(prospect).to_contain_text('Elin Morgan')
    assert not errors,errors
    print(f'Bristol: £18,000 one-season offer countered at {wage} for two years, confirmation and role survived reload, and Elin wrote a named academy scouting report.')
