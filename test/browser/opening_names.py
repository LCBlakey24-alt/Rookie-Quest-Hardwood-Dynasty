"""A new career shows the replacement names in the opening rosters; one begun before them keeps its first names.
The earlier career is this build's own save with the marker removed, imported as a file. Its names must survive a cold
reload and a visit to the new-career screens, and a new career begun from there must still get the replacements."""
import json
import os
import re
import tempfile
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8790')
FIRST = {'Amir Khan', 'Charlie Moore', 'Dev Patel', 'Henry Lawson'}
NOW = {'Amir Shafiq', 'Charlie Ockley', 'Dev Solanki', 'Henry Thurlby'}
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


def saved(page):
    expect(page.locator('.gm-career-view')).to_be_visible()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)


def leicester(page):
    """The Leicester squad as the player search lists it."""
    button(page, 'Transfer market').click()
    page.get_by_label('Search players and clubs').fill('Leicester Foxes')
    rows = page.get_by_role('complementary', name='Search results').get_by_role('button', name=re.compile(' at Leicester Foxes$'))
    expect(rows.first).to_be_visible()
    names = set()
    while True:
        names |= {label[5:-len(' at Leicester Foxes')] for label in rows.evaluate_all('items => items.map(item => item.getAttribute("aria-label"))')}
        following = button(page, 'Next players')
        if not following.count() or following.is_disabled():
            return names
        following.click()


def check(page, wanted, other, step):
    names = leicester(page)
    assert wanted <= names and not other & names, (step, sorted(names))


def accept(page, club):
    button(page, f'View club offer: {club}').click()
    button(page, 'Accept job').click()
    saved(page)


def main(browser):
    page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    accept(page, 'Bristol Breakers')
    career = page.evaluate(READ)
    assert career['careerHistory']['portraitCohort']['openingNames'] == 2
    check(page, NOW, FIRST, 'new career')

    del career['careerHistory']['portraitCohort']['openingNames']
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, 'earlier.json')
        with open(path, 'w') as file:
            json.dump(career, file)
        button(page, 'Main menu').click()
        button(page, 'Load Game').click()
        page.get_by_label('Import a save file').set_input_files(path)
        page.get_by_label('Career name').fill('Earlier career')
        button(page, 'Import and continue').click()
        saved(page)
    check(page, FIRST, NOW, 'imported earlier career')
    page.reload()
    button(page, 'Continue').click()
    saved(page)
    check(page, FIRST, NOW, 'earlier career after a cold reload')

    # Looking at a job and turning back leaves the open career alone.
    button(page, 'Main menu').click()
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'View club offer: Leicester Foxes').click()
    expect(button(page, 'Accept job')).to_be_visible()
    button(page, 'Back to main menu').click()
    button(page, 'Continue').click()
    saved(page)
    check(page, FIRST, NOW, 'earlier career after the club setup')
    assert 'openingNames' not in page.evaluate(READ)['careerHistory']['portraitCohort']

    # A new career begun while the earlier one is open takes the replacements into its own squad.
    button(page, 'Main menu').click()
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    accept(page, 'Leicester Foxes')
    begun = page.evaluate(READ)
    squad = {player['name'] for player in begun['selectedTeamState']['roster']}
    assert begun['careerHistory']['portraitCohort']['openingNames'] == 2
    assert NOW <= squad and not FIRST & squad, sorted(squad)

    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    page.get_by_role('button', name=re.compile('Earlier career')).first.click()
    saved(page)
    check(page, FIRST, NOW, 'earlier career reopened')
    assert not errors, errors
    print('New careers show the replacements; an earlier career keeps its first names through import, reload, club setup and reopening.')


if __name__ == '__main__':
    with sync_playwright() as runner:
        main(runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote']))
