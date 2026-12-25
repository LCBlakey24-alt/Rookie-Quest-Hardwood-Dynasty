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

def calendar(page):
    return page.get_by_label('Team training calendar', exact=True)

def choose(page, label, value):
    page.get_by_label(label, exact=True).select_option(value)

def report_slots(save, day):
    return [row['period'] for row in save['careerHistory'].get('teamTrainingLog',[]) if row['day']==day]

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox','--no-zygote'])
    context = browser.new_context(viewport={'width':1280,'height':720}, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(19000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    start(page, 'BSBL · Great Britain', 'Bristol Breakers')
    button(page,'Training').click()
    panel = calendar(page)
    choose(page,'Morning session','spotShooting')
    button(panel,'Player training').click()
    choose(page,'Training player','bristol-2')
    choose(page,'Focus type','skill')
    choose(page,'Individual focus','drivingLayup')
    choose(page,'Individual time','morning')
    button(panel,'Save individual assignment').click()
    expect(panel.get_by_text('assignment saved for Dante Vale.',exact=False)).to_be_visible()
    wait_save(page)
    planned = page.evaluate(READ)['careerHistory']['teamTraining']
    date = min(int(key) for key in planned['individual'])
    assert planned['individual'][str(date)]['bristol-2']['target'] == {'kind':'skill','id':'drivingLayup'}
    assert planned['days'][str(date)]['morning']['session'] == 'spotShooting'

    page.reload()
    button(page,'Continue').click()
    button(page,'Training').click()
    button(panel,'Player training').click()
    choose(page,'Training player','bristol-2')
    expect(page.get_by_label('Individual focus',exact=True)).to_have_value('drivingLayup')
    button(page,'Dashboard').click()
    button(page,'Advance One Day').click()
    wait_save(page)
    after = page.evaluate(READ)
    players = {p['id']:p for p in after['selectedTeamState']['roster']}
    progress = players['bristol-2']['teamTraining']['progress']
    assert progress['drivingLayup'] > 0 and 'corner' not in progress
    assert players['bristol-1']['teamTraining']['progress']['corner'] > 0
    reports = [r for r in after['careerHistory']['teamTrainingLog'] if r['day'] == date]
    assert len(reports)==2
    details=next(r for r in reports if r.get('playerId')=='bristol-2')
    assert 'Driving layup' in details['title']
    assert next(r for r in reports if not r.get('playerId'))['excludedPlayerIds'] == ['bristol-2']
    button(page,'Training').click()
    button(panel,'Player training').click()
    choose(page,'Training player','bristol-2')
    expect(panel.get_by_text('Dante Vale · Driving layup',exact=False)).to_be_visible()

    page.reload()
    button(page,'Continue').click()
    button(page,'Quick Sim My Next Game').click()
    wait_save(page)
    before=page.evaluate(READ)
    assert len([r for r in before['careerHistory']['teamTrainingLog'] if r.get('playerId')=='bristol-2' and r['day']==date]) == 1
    assert not errors, errors
    print('Bristol at 720p: Dante’s saved driving-layup drill replaced only his team slot. The rest practised shooting; reload and Quick Sim did not duplicate the report.')
    browser.close()
