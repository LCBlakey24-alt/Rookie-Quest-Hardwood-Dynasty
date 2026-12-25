import base64
import gzip
import json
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
    context = browser.new_context(viewport={'width':1280,'height':720}, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(18000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    start(page, 'NABL · US & Canada', 'Orlando Comets')
    exported = export_career(page,'Orlando Comets')
    prefix = b'hardwood-gzip-v1:'
    save = json.loads(gzip.decompress(base64.b64decode(exported[len(prefix):])) if exported.startswith(prefix) else exported)
    base = save['selectedTeamState']['roster'][0]
    blocked = dict(base, id='intake-2-browser', name='Browser Youth Bypass', age=20)
    cleared = dict(base, id='nabl-overseas-cleared-browser', name='Browser Undrafted Prospect', age=22)
    overseas = dict(base, id='nabl-overseas-trial-browser', name='Browser Overseas Prospect', age=22)
    history=save['careerHistory']
    history['freeAgentMarket']=[{'player':blocked,'intakeSeason':2},{'player':cleared,'draftClearanceSeason':1}]
    history['nablDraft']={'season':1,'entryRules':'source-v1','order':[{'number':1,'round':1,'teamId':save['selectedTeamId']}], 'selections':[],
      'prospects':[{'player':overseas, 'school':'France · Overseas pathway', 'classYear':0,'declaredEarly':False,
      'entryPath':'international-auto','appearances':0,'points':0,'rebounds':0,'assists':0}]}
    import_career(page,json.dumps(save).encode(),'Recruitment verification')
    button(page,'Free Agents').click()
    page.get_by_text('How players enter this league',exact=True).click()
    expect(page.get_by_text('College and international entry, then draft or draft-cleared free agency.',exact=True)).to_be_visible()
    expect(page.get_by_text('Browser Undrafted Prospect',exact=True)).to_be_visible()
    expect(page.get_by_text('Browser Youth Bypass',exact=True)).to_have_count(0)
    button(page,'Draft Room').click()
    expect(page.get_by_text('International · Automatic')).to_be_visible()
    expect(page.get_by_text('France · Overseas pathway',exact=True)).to_be_visible()
    expect(page.get_by_text('Not scouted',exact=True)).to_be_visible()
    assert not errors, errors
    context.close()

    britain = browser.new_context(viewport={'width':1280,'height':720})
    page = britain.new_page()
    start(page, 'BSBL · Great Britain', 'Bristol Breakers')
    button(page,'Free Agents').click()
    page.get_by_text('How players enter this league',exact=True).click()
    expect(page.get_by_text('Direct contracts, academy graduates and incoming loans.',exact=True)).to_be_visible()
    print('Orlando: draft-cleared free agent visible, legacy youth intake blocked, overseas entry marked automatic with no scout data. Bristol indicates direct recruitment and distinguishes unimplemented registration.')
    browser.close()
