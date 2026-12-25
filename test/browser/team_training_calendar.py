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
    context = browser.new_context(viewport={'width':1920,'height':1080}, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(19000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    start(page, 'BSBL · Great Britain', 'Bristol Breakers')
    button(page,'Full schedule').click()
    button(page,'Month view').click()
    button(page,'Open training for this date').click()
    expect(calendar(page).get_by_text('No training sessions can be scheduled.', exact=False)).to_be_visible()
    button(calendar(page),'Today').click()
    choose(page,'Monthly preset','offence')
    button(calendar(page),'Apply preset to this month').click()
    choose(page,'Morning session','spotShooting')
    choose(page,'Afternoon session','playmaking')
    choose(page,'Evening session','interiorDefence')
    choose(page,'Evening intensity','Hard')
    wait_save(page)
    agenda = page.evaluate(READ)['careerHistory']['teamTraining']['days']
    date = min(int(key) for key in agenda)
    assert set(agenda[str(date)]) == {'morning','afternoon','evening'}
    assert agenda[str(date)]['evening']['intensity'] == 'Hard'
    file = export_career(page, 'Bristol Breakers')

    button(page,'Dashboard').click()
    button(page,'Advance One Day').click()
    wait_save(page)
    partial = page.evaluate(READ)
    assert report_slots(partial,date) == ['morning','afternoon','evening']
    assert any(p.get('teamTraining',{}).get('progress') for p in partial['selectedTeamState']['roster'])
    page.reload()
    button(page,'Continue').click()
    assert report_slots(page.evaluate(READ),date) == report_slots(partial,date)
    button(page,'Quick Sim My Next Game').click()
    wait_save(page)
    manual = page.evaluate(READ)
    import_career(page,file,'Training shortcut comparison')
    button(page,'Quick Sim My Next Game').click()
    wait_save(page)
    fast = page.evaluate(READ)
    assert fast['careerHistory']['teamTrainingLog'] == manual['careerHistory']['teamTrainingLog']
    assert fast['selectedTeamState'] == manual['selectedTeamState']
    assert fast['results'][-1] == manual['results'][-1]
    print('Bristol: calendar protects match day; three different session slots and intensity persist and execute once, with identical Quick Sim and partial-prep+reload.', flush=True)

    page.get_by_text('Simulation shortcuts', exact=True).click()
    choose(page,'Select simulation target','Season End')
    button(page,'Simulate To Key Event').click()
    button(page,'Plan offseason training').wait_for(timeout=90000)
    button(page,'Plan offseason training').click()
    choose(page,'Monthly preset','physical')
    button(calendar(page),'Apply preset to this month').click()
    wait_save(page)
    before = page.evaluate(READ)
    button(calendar(page),'Advance offseason training week').click()
    wait_save(page)
    after = page.evaluate(READ)
    assert not before['careerHistory']['teamTraining'].get('offseason')
    end = after['careerHistory']['teamTraining']['offseason']['through']
    assert after['careerHistory']['teamTraining']['offseason']['season'] == 1
    assert any(row.get('session') in ('strength','explosiveness') and end-6 <= row['day'] <= end for row in after['careerHistory']['teamTrainingLog'])
    assert after['selectedTeamState'] != before['selectedTeamState']
    page.reload()
    button(page,'Continue').click()
    button(page,'Training').click()
    assert page.evaluate(READ)['careerHistory']['teamTraining']['offseason']['through'] == end
    button(calendar(page),'Advance offseason training week').click()
    wait_save(page)
    final = page.evaluate(READ)
    assert final['careerHistory']['teamTraining']['offseason']['through'] == end+7
    keys = [(row['day'],row['period']) for row in final['careerHistory']['teamTrainingLog']]
    assert len(keys)==len(set(keys))
    assert not errors, errors
    print('The offseason processed seven dates at a time, with physical training and progress preserved across reload.', flush=True)
    browser.close()
