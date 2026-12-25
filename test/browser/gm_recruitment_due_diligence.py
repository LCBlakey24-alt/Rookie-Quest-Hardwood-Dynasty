"""Browser regression for rival workload; run against a built Hardwood preview."""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8790')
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
 const bytes = Uint8Array.from(atob(raw.slice(prefix.length)), c => c.charCodeAt(0));
 const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return JSON.parse(await new Response(stream).text());
})"""

def button(page, label):
    return page.get_by_role('button', name=label, exact=True)

def wait_save(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)

def start(page, league, club):
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, league).click()
    button(page, 'View club offer: ' + club).click()
    button(page, 'Accept job').click()
    wait_save(page)

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox','--no-zygote'])
    context = browser.new_context(viewport={'width': 1920,'height': 1080})
    page = context.new_page()
    page.set_default_timeout(16000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    start(page, 'BSBL · Great Britain', 'Bristol Breakers')
    button(page,'Free Agents').click()
    button(page,'Shortlist Oskar Lind').click()
    target = page.get_by_label('Oskar Lind', exact=True)
    expect(target.get_by_text('Not scouted').first).to_be_visible()
    button(page,'Request spacing report for Oskar Lind').click()
    expect(target.get_by_role('status')).to_contain_text('is scouting')
    expect(target.get_by_text('Not scouted').first).to_be_visible()
    page.reload()
    button(page,'Continue').click()
    button(page,'Free Agents').click()
    expect(target.get_by_role('status')).to_contain_text('is scouting')
    button(page,'Dashboard').click()
    button(page,'Advance One Day').click()
    button(page,'Free Agents').click()
    expect(target.get_by_text('Scout’s role estimate:', exact=False)).to_be_visible()
    expect(target.get_by_text('Not scouted')).to_have_count(0)
    button(page,'Negotiate with Oskar Lind').click()
    expect(page.get_by_role('heading', name='Contract Offers')).to_be_visible()
    assert 'Oskar Lind' in page.locator('.trade-form select').first.locator('option:checked').inner_text()
    assert page.get_by_label('Annual salary (£)').input_value() == ''

    button(page,'Staff').click()
    button(page,'Staff Recruitment').click()
    button(page,'Hire Elin Morgan').click()
    expect(page.get_by_text('Elin Morgan joined as Physio.')).to_be_visible()
    button(page,'Trade Centre').click()
    form = page.get_by_role('group', name='Propose a player swap')
    form.get_by_role('combobox', name='Other club').select_option('glasgow-giants')
    form.get_by_role('combobox', name='Offer player').select_option('bristol-1')
    form.get_by_role('combobox', name='Request player').select_option('glasgow-8')
    button(page,'Send trade offer').click()
    expect(page.get_by_label('Current offer')).to_contain_text('Awaiting their reply')
    button(page,'Dashboard').click()
    button(page,'Advance One Day').click()
    button(page,'Trade Centre').click()
    offer = page.get_by_label('Current offer')
    expect(offer).to_contain_text('Accepted in principle')
    expect(offer).to_contain_text('Unverified')
    button(page,'Request scout report').click()
    expect(offer).to_contain_text('Scout report')
    button(page,'Request medical inspection').click()
    wait_save(page)
    saved = page.evaluate(READ)
    medical = saved['careerHistory']['clubTradeOffer']['medical']
    assert medical['kind'] in ('cleared','refused'), medical
    assert medical['by'] == 'Elin Morgan'
    assert not saved['careerHistory'].get('completedClubTrades')
    print('Bristol: scout report kept private until next prep step; named trade medical returned ' + medical['kind'] + ' with neither player moved.')
    assert not errors, errors
    browser.close()
