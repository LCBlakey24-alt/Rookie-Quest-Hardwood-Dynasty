"""Everyone a new career generates has a name of their own.
Reads all 96 college rosters through the prospect board of a new Orlando career, and the academy intake of
new careers in Britain and Japan, checks the saved career is marked for the shared name lists, and reads the
same names again after a cold reload."""
import os
import re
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


def saved(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)


def start(browser, league, club):
    page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    toggle = button(page, 'Change league')
    if toggle.is_visible() and toggle.get_attribute('aria-expanded') != 'true':
        toggle.click()
    if league:
        page.get_by_role('button', name=re.compile('^' + re.escape(league) + ' · ')).click()
    button(page, f'View club offer: {club}').click()
    button(page, 'Accept job').click()
    expect(page.locator('.gm-career-view')).to_be_visible()
    saved(page)
    career = page.evaluate(READ)
    cohort = career['careerHistory']['portraitCohort']
    assert cohort['namesFrom'] == 1 and cohort['firstSeason'] == 1, cohort
    return page, errors, career


def reload(page):
    saved(page)
    page.reload()
    button(page, 'Continue').click()
    expect(page.locator('.gm-career-view')).to_be_visible()


def parts(name):
    first, rest = name.split(' ', 1)
    return first, rest


def college_rosters(page):
    """Every school's ten players, read from the prospect board one school at a time."""
    button(page, 'College Basketball').click()
    button(page, 'Prospect board').click()
    school = page.get_by_label('Prospect school')
    options = school.locator('option').all_inner_texts()
    assert len(options) == 97, len(options)
    board = page.get_by_role('table', name='College prospect board')
    rosters = {}
    for index in range(1, len(options)):
        school.select_option(index=index)
        expect(page.locator('.college-school-heading h3')).to_have_attribute('aria-label', options[index])
        expect(board.get_by_role('button', name=re.compile('^Watch '))).to_have_count(10)
        rosters[options[index]] = board.get_by_role('button', name=re.compile('^Watch ')).evaluate_all(
            'items => items.map(item => item.getAttribute("aria-label").slice(6))')
    return rosters


def academy_names(page):
    button(page, 'Free Agents').click()
    academy = page.get_by_label('Club Academy', exact=True)
    expect(academy).to_contain_text('4 registered')
    return academy.get_by_role('article').evaluate_all('items => items.map(item => item.getAttribute("aria-label"))')


def north_america(browser):
    page, errors, career = start(browser, 'NABL', 'Orlando Comets')
    rosters = college_rosters(page)
    everyone = [name for roster in rosters.values() for name in roster]
    assert len(everyone) == 960, len(everyone)
    repeated = sorted({name for name in everyone if everyone.count(name) > 1})
    assert not repeated, repeated
    # An opening roster arrives together, so team-mates also differ in both parts of their names.
    for school, roster in rosters.items():
        for side in (0, 1):
            assert len({parts(name)[side] for name in roster}) == 10, (school, roster)
    club = {player['name'] for player in career['selectedTeamState']['roster']}
    assert len(club) == len(career['selectedTeamState']['roster'])
    assert not club & set(everyone), club & set(everyone)
    reload(page)
    assert college_rosters(page) == rosters, 'College names changed on reload.'
    assert not errors, errors
    page.context.close()
    print(f'Orlando: 960 college players, 960 names; {len(rosters)} rosters unchanged after a cold reload.')


def academy(browser, league, club):
    page, errors, career = start(browser, league, club)
    names = academy_names(page)
    squad = [player['name'] for player in career['selectedTeamState']['roster']]
    assert len(names) == 4 and len(set(names)) == 4, names
    assert not set(names) & set(squad), set(names) & set(squad)
    # Japan's stock rosters use up their own name combinations, so its academy used to add an initial.
    assert not [name for name in names if name.endswith('.')], names
    reload(page)
    assert academy_names(page) == names, 'Academy names changed on reload.'
    assert not errors, errors
    page.context.close()
    print(f'{club}: academy intake {", ".join(names)}; unchanged after a cold reload.')


if __name__ == '__main__':
    with sync_playwright() as runner:
        browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
        north_america(browser)
        academy(browser, None, 'Bristol Breakers')
        academy(browser, 'JPL', 'Sapporo Snowhorns')
        browser.close()
