"""Browser regression for rival workload; run against a built Hardwood preview."""
import json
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

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox','--no-zygote'])
    context = browser.new_context(viewport={'width': 1280, 'height': 720}, accept_downloads=True)
    page = context.new_page()
    page.set_default_timeout(18000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'NABL · US & Canada').click()
    button(page, 'View club offer: Orlando Comets').click()
    button(page, 'Accept job').click()
    for _ in range(2):
        button(page, 'Quick Sim My Next Game').click()
        wait_save(page)
    snapshot = page.evaluate(READ)
    ledger = snapshot['careerHistory']['rivalWorkload']
    assert ledger['season'] == 1 and len(ledger['clubs']) == 29
    assert snapshot['selectedTeamId'] not in ledger['clubs']
    assert any(fatigue > 0 for club in ledger['clubs'].values() for fatigue in club['fatigue'].values())
    for club in ledger['clubs'].values():
        assert club['form'] and set(club['form']).issubset(club['fatigue'])
        assert all(isinstance(value, int) and 40 <= value <= 99 for value in club['form'].values())
    expect(page.locator('[aria-label="Opponent schedule"]')).to_contain_text('Back-to-back')

    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    with page.expect_download() as d:
        button(page, 'Export Orlando Comets').click()
    file = Path(d.value.path()).read_bytes()
    button(page, 'Open Orlando Comets').click()
    button(page, 'Sim to Half-Time').click()
    expect(button(page, 'Keep Plan')).to_be_visible()
    wait_save(page)
    paused = page.evaluate(READ)
    pending = paused['pendingMatch']
    side = 'away' if pending['match']['home']['team']['id'] == snapshot['selectedTeamId'] else 'home'
    enemy = pending['match'][side]['team']
    assert any(p.get('fatigue', 0) > 2 for p in enemy['roster'])
    assert paused['careerHistory']['rivalWorkload']['clubs'][enemy['id']] == ledger['clubs'][enemy['id']]
    page.reload()
    button(page, 'Continue').click()
    expect(button(page, 'Keep Plan')).to_be_visible()
    assert page.evaluate(READ)['pendingMatch'] == pending
    button(page, 'Keep Plan').click()
    wait_save(page)
    manual = page.evaluate(READ)
    assert manual['careerHistory']['rivalWorkload']['clubs'][enemy['id']]['lastDay'] == ledger['clubs'][enemy['id']]['lastDay'] + 1

    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    page.get_by_label('Import a save file').set_input_files({'name':'orlando.json','mimeType':'application/json','buffer':file})
    page.get_by_label('Career name').fill('Quick comparison')
    button(page, 'Import and continue').click()
    button(page, 'Quick Sim My Next Game').click()
    wait_save(page)
    quick = page.evaluate(READ)
    assert manual['results'][-1] == quick['results'][-1]
    assert manual['careerHistory']['rivalWorkload'] == quick['careerHistory']['rivalWorkload']
    assert not errors, errors
    print('Orlando: all 29 rivals carry workload and form; opponent back-to-back is shown; paused game survives reload and matches quick sim.')
    browser.close()
