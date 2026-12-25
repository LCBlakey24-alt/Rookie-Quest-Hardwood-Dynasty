"""Browser regression for schedule-driven fatigue; run against a built Hardwood preview."""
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
    page.set_default_timeout(14000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    page.get_by_role('button', name='NABL · US & Canada', exact=True).click()
    button(page, 'View club offer: Orlando Comets').click()
    button(page, 'Accept job').click()
    for _ in range(2):
        button(page, 'Quick Sim My Next Game').click()
        wait_save(page)
    expect(page.get_by_label('Short turnaround')).to_contain_text('Back-to-back')

    button(page, 'View projected fatigue and minutes').click()
    comparison = page.get_by_label('Lineup comparison')
    expect(comparison.get_by_role('columnheader', name='Fatigue / 99')).to_be_visible()
    projected = comparison.locator('tbody tr').evaluate_all(
      "(rows) => Object.fromEntries(rows.map(row => [row.children[0].childNodes[0].textContent, Number(row.children[1].textContent)]))"
    )
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    with page.expect_download() as d:
        button(page, 'Export Orlando Comets').click()
    file = Path(d.value.path()).read_bytes()
    # Manual recovery slot on a back-to-back must not subtract two fatigue as
    # the previous calendar-only model did.
    button(page, 'Open Orlando Comets').click()
    before = page.evaluate(READ)
    button(page, 'Advance Prep Slot').click()
    wait_save(page)
    after = page.evaluate(READ)
    assert after['managerRoutine']['day'] == 1
    assert [p.get('fatigue', 0) for p in before['selectedTeamState']['roster']] == [p.get('fatigue', 0) for p in after['selectedTeamState']['roster']]
    page.reload()
    button(page, 'Continue').click()
    expect(page.get_by_label('Short turnaround')).to_contain_text('Back-to-back')
    button(page, 'View projected fatigue and minutes').click()
    expect(comparison.get_by_role('columnheader', name='Fatigue / 99')).to_be_visible()
    assert projected == comparison.locator('tbody tr').evaluate_all(
      "(rows) => Object.fromEntries(rows.map(row => [row.children[0].childNodes[0].textContent, Number(row.children[1].textContent)]))"
    )
    button(page, 'Dashboard').click()
    button(page, 'Quick Sim My Next Game').click()
    wait_save(page)
    manual = page.evaluate(READ)
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    page.get_by_label('Import a save file').set_input_files({'name':'orlando.json','mimeType':'application/json','buffer':file})
    page.get_by_label('Career name').fill('Quick comparison')
    button(page, 'Import and continue').click()
    button(page, 'Quick Sim My Next Game').click()
    wait_save(page)
    quick = page.evaluate(READ)
    assert manual['results'][-1] == quick['results'][-1]
    assert manual['selectedTeamState'] == quick['selectedTeamState']
    assert not errors, errors
    print('Orlando back-to-back: no passive rest, staff projections survive reload, and quick sim matches step-by-step prep.')
    browser.close()
