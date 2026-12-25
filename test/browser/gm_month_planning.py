"""Browser regression for rival workload; run against a built Hardwood preview."""
import os
from pathlib import Path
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

def export_career(page, club):
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    with page.expect_download() as download:
        button(page, 'Export ' + club).click()
    file = Path(download.value.path()).read_bytes()
    button(page, 'Open ' + club).click()
    return file

def import_career(page, file, name):
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    page.get_by_label('Import a save file').set_input_files({'name':'save.json','mimeType':'application/json','buffer':file})
    page.get_by_label('Career name').fill(name)
    button(page, 'Import and continue').click()

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox','--no-zygote'])
    context = browser.new_context(viewport={'width': 1280,'height': 720}, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    start(page, 'NABL · US & Canada', 'Orlando Comets')
    button(page, 'Quick Sim My Next Game').click()
    wait_save(page)
    base = page.evaluate(READ)
    star = max((p for p in base['selectedTeamState']['roster'] if not p.get('injury') and p['position'] in ('PG','SG')), key=lambda p:p['overall'])
    file = export_career(page,'Orlando Comets')
    button(page, 'Dashboard').click()
    button(page, 'Full schedule').click()
    button(page, 'Month view').click()
    calendar = page.get_by_label('Season calendar', exact=True)
    expect(calendar.get_by_role('heading', name='October 2026')).to_be_visible()
    button(calendar, 'Next month').click()
    expect(calendar.get_by_role('heading', name='November 2026')).to_be_visible()
    button(calendar, 'Plan workload').click()
    next_month_fixture = page.get_by_label('Workload fixture', exact=True).input_value()
    assert next_month_fixture
    button(page,'Schedule').click()
    button(page,'Month view').click()
    button(page,'Current month').click()
    button(page,'Plan workload').click()
    target = page.get_by_label('Workload fixture', exact=True).input_value()
    assert target != next_month_fixture
    cap = page.get_by_label(star['name'] + ' fixture minutes cap', exact=True)
    cap.fill('0')
    page.get_by_label('Fixture preparation', exact=True).select_option('recovery')
    wait_save(page)
    page.reload()
    button(page,'Continue').click()
    button(page,'Staff').click()
    expect(cap).to_have_value('0')
    expect(page.get_by_label('Fixture preparation', exact=True)).to_have_value('recovery')
    button(page,'Dashboard').click()
    button(page,'Quick Sim My Next Game').click()
    wait_save(page)
    protected = page.evaluate(READ)
    managed_id = base['selectedTeamId']
    result = protected['results'][-1]
    assert result['fixtureId'] == target
    side = 'home' if result['homeTeamId'] == managed_id else 'away'
    assert sum(row['minutes'] for row in result[side+'BoxScore'] if row['playerId']==star['id']) == 0
    assert [practice['focus'] for practice in result['managerPreparation']] == ['Conditioning','Conditioning']

    import_career(page,file,'Unprotected comparison')
    button(page,'Quick Sim My Next Game').click()
    wait_save(page)
    normal = page.evaluate(READ)
    def fatigue(save):
        return next(p.get('fatigue',0) for p in save['selectedTeamState']['roster'] if p['id']==star['id'])
    assert fatigue(protected) < fatigue(normal), (star['name'], fatigue(protected), fatigue(normal))
    print(f"Verified restart: {star['name']} rested for the first of Orlando’s back-to-back, {fatigue(protected)} vs {fatigue(normal)} fatigue for game two.")
    assert not errors, errors
    browser.close()
