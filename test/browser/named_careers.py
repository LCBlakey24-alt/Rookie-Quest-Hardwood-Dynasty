"""Run against a built preview: GAME_URL=http://127.0.0.1:8786 python test/browser/named_careers.py."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8786')
KEY = 'hoop-dynasty-manager-save-v1'
LEGACY = json.dumps({'version': 1, 'selectedTeamId': 'bristol-breakers', 'results': [],
                     'tactics': {}, 'savedAt': '2026-12-06T20:00:00.000Z'})
READ = """() => new Promise((resolve, reject) => {
 const open = indexedDB.open('hardwood-dynasty-careers');
 open.onerror = () => reject(open.error);
 open.onsuccess = () => {
   const db = open.result, tx = db.transaction(['careers', 'selection']);
   tx.oncomplete = () => { db.close(); resolve({rows: rows.result, selection: active.result}); };
   tx.onerror = () => reject(tx.error);
   const rows = tx.objectStore('careers').getAll(), active = tx.objectStore('selection').get('current');
 };
})"""
PUT = """([id, change]) => new Promise((resolve, reject) => {
 const open = indexedDB.open('hardwood-dynasty-careers');
 open.onerror = () => reject(open.error);
 open.onsuccess = () => {
   const db = open.result, tx = db.transaction('careers', 'readwrite'), store = tx.objectStore('careers');
   tx.oncomplete = () => { db.close(); resolve(); };
   tx.onerror = () => reject(tx.error);
   const get = store.get(id);
   get.onsuccess = () => store.put({...get.result, ...change});
 };
})"""
QUOTA = """() => {
 const put = IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put = function(...args) {
   if (this.name === 'careers') throw new DOMException('Test quota', 'QuotaExceededError');
   return put.apply(this, args);
 };
}"""
def check_menu(page):
    page.get_by_role('button', name='Main menu', exact=True).click()
    page.get_by_role('button', name='Load Game', exact=True).click()

def get_row(page, name):
    return next(row for row in page.evaluate(READ)['rows'] if row['name'] == name)

def continue_game(page):
    page.get_by_role('button', name='Continue', exact=True).click()

def new_career(page, club, name, league=None):
    page.get_by_role('button', name='New GM Career').click(); page.get_by_role('button', name='Confirm manager profile').click()
    if league:
        page.get_by_role('button', name=league, exact=False).click()
    page.get_by_role('button', name=f'View club offer: {club}').click()
    page.get_by_label('Career name').fill(name)
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.get_by_role('heading', name=club, exact=True)).to_be_visible()

with sync_playwright() as playwright:
    executable = os.environ.get('CHROMIUM_PATH')
    browser = playwright.chromium.launch(executable_path=executable, args=['--no-sandbox', '--no-zygote'])
    context = browser.new_context(viewport={'width': 1280, 'height': 720}, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(14000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    page.evaluate('([key, raw]) => {localStorage.setItem(key, raw); localStorage.setItem(key + "-backup", raw);}', [KEY, LEGACY])
    page.reload()
    continue_game(page)
    expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible()
    check_menu(page)
    page.get_by_role('button', name='Make a named copy of current career').click()
    page.get_by_label('Career name').fill('Bristol Rebuild')
    page.get_by_role('button', name='Copy and continue').click()
    page.get_by_role('button', name='Quick Sim My Next Game', exact=True).click()
    page.get_by_role('button', name='Main menu', exact=True).click()
    page.get_by_role('button', name='Load Game', exact=True).click()
    expect(page.get_by_role('button', name='Recover previous checkpoint for Bristol Rebuild')).to_be_visible()
    bristol = get_row(page, 'Bristol Rebuild')
    assert len(json.loads(bristol['latest'])['results']) > len(json.loads(bristol['backup'])['results'])
    page.get_by_role('button', name='Back to main menu').click()
    new_career(page, 'Orlando Comets', 'Orlando Contenders', 'NABL')
    check_menu(page)
    page.get_by_role('button', name='Open Bristol Rebuild').click()
    expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible()
    page.reload()
    expect(page.get_by_text('Bristol Rebuild', exact=True)).to_be_visible()
    continue_game(page)
    check_menu(page)
    page.get_by_role('button', name='Rename Orlando Contenders').click()
    page.get_by_label('Career name').fill('Orlando Challenge')
    page.get_by_role('button', name='Save name', exact=True).click()
    with page.expect_download() as download:
        page.get_by_role('button', name='Export Orlando Challenge').click()
    exported = Path(download.value.path()).read_bytes()
    upload = page.get_by_label('Import a save file')
    upload.set_input_files({'name': 'invalid.json', 'mimeType': 'application/json', 'buffer': b'invalid'})
    expect(page.get_by_text('This file could not be read as a Hardwood Champions save.', exact=False)).to_be_visible()
    upload.set_input_files({'name': 'orlando.json', 'mimeType': 'application/json', 'buffer': exported})
    page.get_by_label('Career name').fill('Orlando Imported')
    page.get_by_role('button', name='Import and continue').click()
    expect(page.get_by_role('heading', name='Orlando Comets', exact=True)).to_be_visible()
    check_menu(page)
    page.get_by_role('button', name='Delete Orlando Challenge').click()
    page.get_by_role('button', name='Cancel', exact=True).click()
    expect(page.get_by_role('heading', name='Orlando Challenge', exact=True)).to_be_visible()
    page.get_by_role('button', name='Delete Orlando Challenge').click()
    page.get_by_role('button', name='Delete career', exact=True).click()
    expect(page.get_by_role('heading', name='Orlando Challenge', exact=True)).to_have_count(0)
    assert page.evaluate('(key) => [localStorage.getItem(key), localStorage.getItem(key + "-backup")]', KEY) == [LEGACY, LEGACY]
    print('Legacy data untouched; careers switch, reload, rename, export/import and confirm deletion', flush=True)

    corrupt = '{unreadable'
    page.evaluate(PUT, [bristol['id'], {'latest': corrupt}])
    page.get_by_role('button', name='Open Bristol Rebuild').click()
    expect(page.get_by_text('The last named career could not be read.', exact=False)).to_be_visible()
    assert page.evaluate(READ)['selection'] == get_row(page, 'Orlando Imported')['id']
    page.get_by_role('button', name='Recover previous checkpoint for Bristol Rebuild').click()
    page.get_by_role('button', name='Recover as new career').click()
    expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible()
    recovered = get_row(page, 'Bristol Rebuild (Recovered)')
    assert json.loads(recovered['latest'])['results'] == json.loads(bristol['backup'])['results']
    assert get_row(page, 'Bristol Rebuild')['latest'] == corrupt
    print('Corrupt latest save did not replace the active career; previous checkpoint recovered separately', flush=True)

    page.evaluate(QUOTA)
    page.get_by_role('button', name='Quick Sim My Next Game', exact=True).click()
    expect(page.get_by_role('alert')).to_contain_text('Browser storage is full.')
    assert get_row(page, 'Bristol Rebuild (Recovered)')['latest'] == recovered['latest']
    with page.expect_download() as download:
        page.get_by_role('button', name='Export Current Career', exact=True).click()
    assert len(json.loads(Path(download.value.path()).read_text())['results']) > len(json.loads(recovered['latest'])['results'])
    page.reload()
    continue_game(page)

    tab = context.new_page()
    tab.goto(URL)
    continue_game(tab)
    page.get_by_role('button', name='Quick Sim My Next Game', exact=True).click()
    page.get_by_role('button', name='Main menu', exact=True).click()
    page.get_by_role('button', name='Load Game', exact=True).click()
    expect(page.get_by_role('button', name='Recover previous checkpoint for Bristol Rebuild (Recovered)')).to_be_visible()
    current = get_row(page, 'Bristol Rebuild (Recovered)')
    tab.get_by_role('button', name='Quick Sim My Next Game', exact=True).click()
    expect(tab.get_by_role('alert')).to_contain_text('This career changed in another tab.')
    assert get_row(page, 'Bristol Rebuild (Recovered)')['latest'] == current['latest']
    assert not errors, errors
    print('Failed write exported the newer in-memory results; stale second tab could not overwrite the saved career', flush=True)
    browser.close()
