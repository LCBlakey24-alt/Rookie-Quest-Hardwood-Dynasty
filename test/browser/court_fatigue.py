"""Browser regression for live court fatigue; run against a built Hardwood preview."""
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

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox','--no-zygote'])
    context = browser.new_context(viewport={'width': 1920, 'height': 1080}, reduced_motion='reduce')
    page = context.new_page()
    page.set_default_timeout(14000)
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
    expect(page.get_by_label('Short turnaround')).to_contain_text('higher injury risk')
    button(page, 'Coach Live').click()
    expect(page.get_by_label('Court fatigue')).to_be_visible()
    wait_save(page)
    initial = page.evaluate(READ)['pendingMatch']
    side = initial['live']['sides']
    slot = page.get_by_label('Slot 1', exact=True)
    original = slot.input_value()
    chosen_reserve = slot.locator('option:not(:checked)').first.get_attribute('value')
    slot.select_option(chosen_reserve)
    slot.select_option(original)  # Lock the original five and run a sustained stint.
    for _ in range(7):
        button(page, 'Play Next Minute').click()
    wait_save(page)
    loaded = page.evaluate(READ)['pendingMatch']
    peak = loaded['live']['strain'][side][original]
    assert peak > 8, peak
    expect(slot.locator('option:checked')).to_contain_text('rating from fatigue')
    selected_text = slot.locator('option:checked').inner_text()

    page.reload()
    button(page, 'Continue').click()
    expect(page.get_by_label('Court fatigue')).to_be_visible()
    assert slot.locator('option:checked').inner_text() == selected_text
    assert page.evaluate(READ)['pendingMatch']['live']['strain'] == loaded['live']['strain']
    slot.select_option(chosen_reserve)
    for _ in range(2):
        button(page, 'Play Next Minute').click()
    wait_save(page)
    paused = page.evaluate(READ)['pendingMatch']
    assert paused['live']['strain'][side][original] < peak
    assert paused['match'][side]['team']['roster'] == initial['match'][side]['team']['roster']
    assert not errors, errors
    print("Orlando's third game at 1080p: heavy stint shows rating loss, persists on reload and eases with a substitution.")
    browser.close()
