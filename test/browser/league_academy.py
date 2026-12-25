"""Scout and promote an academy prospect outside the BSBL, then confirm the promotion survives a reload."""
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


def button(scope, label):
    return scope.get_by_role('button', name=label, exact=True)


def wait_save(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)


def start(page, league, club):
    page.goto(URL)
    page.evaluate('indexedDB.deleteDatabase("hardwood-dynasty-careers")')
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    toggle = button(page, 'Change league')
    if toggle.is_visible() and toggle.get_attribute('aria-expanded') != 'true':
        toggle.click()
    button(page, league).click()
    button(page, f'View club offer: {club}').click()
    button(page, 'Accept job').click()
    expect(page.locator('.gm-career-view')).to_be_visible()
    wait_save(page)


def promote(page, club, youth_deal):
    button(page, 'Free Agents').click()
    academy = page.get_by_label('Club Academy', exact=True)
    expect(academy).to_contain_text('Youth development pathway')
    expect(academy).to_contain_text('4 registered')
    expect(academy).to_contain_text(youth_deal + '/year')
    prospect = academy.get_by_role('article').filter(has_text='Age 18 · Joined academy').first
    name = prospect.get_attribute('aria-label')
    button(prospect, 'Scout academy prospect ' + name).click()
    expect(prospect.get_by_text('Scout estimates, not confirmed ratings.')).to_be_visible()
    if not button(prospect, 'Promote academy prospect ' + name).is_enabled():
        button(page, 'Contracts').click()
        page.get_by_role('button', name='Release', exact=True).and_(page.locator('button:enabled')).first.click()
        button(page, 'Free Agents').click()
    button(prospect, 'Promote academy prospect ' + name).click()
    wait_save(page)
    saved = page.evaluate(READ)
    assert any(p['name'] == name and p['id'].startswith('brit-academy-') for p in saved['selectedTeamState']['roster']), name
    page.reload()
    button(page, 'Continue').click()
    button(page, 'Free Agents').click()
    expect(page.get_by_label('Club Academy', exact=True).get_by_text('Promoted this season:', exact=False)).to_contain_text(name)
    return name


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    # The youth deal is one amount everywhere, shown in each league's own currency.
    promoted = [promote(page, club, youth_deal) for league, club, youth_deal in [
        ('FPL · France', 'Paris Muses', '€25,300'), ('NABL · US & Canada', 'Orlando Comets', '$27,500')]
                if not start(page, league, club)]
    assert not errors, errors
    browser.close()
    print(f'Paris and Orlando: scouted and promoted {promoted[0]} and {promoted[1]}; both stayed promoted after reload.')
