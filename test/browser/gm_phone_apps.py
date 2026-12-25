"""Browser regression for the GM phone apps (home screen, Email, Texts, Contacts); run against a built Hardwood preview.

Seeds a disposable career with one preseason camp report so a player text thread exists in Season 1."""
import os
from playwright.sync_api import expect, sync_playwright
URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8790')
DECODE = """async () => {
 const db = await new Promise((res, rej) => { const o = indexedDB.open('hardwood-dynasty-careers'); o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error); });
 const get = (store, key) => new Promise((res) => { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => res(r.result); });
 const id = await get('selection', 'current'); const row = await get('careers', id); db.close();
 const raw = row.latest, prefix = 'hardwood-gzip-v1:';
 let text = raw;
 if (raw.startsWith(prefix)) { const bytes = Uint8Array.from(atob(raw.slice(prefix.length)), c => c.charCodeAt(0));
   text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
 return { id, save: JSON.parse(text) };
}"""
WRITE = """async ([id, save]) => {
 const db = await new Promise((res, rej) => { const o = indexedDB.open('hardwood-dynasty-careers'); o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error); });
 await new Promise((res, rej) => { const tx = db.transaction('careers', 'readwrite'), st = tx.objectStore('careers');
   const g = st.get(id); g.onsuccess = () => st.put({ ...g.result, latest: JSON.stringify(save) }); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
 db.close();
}"""
def button(s, l): return s.get_by_role('button', name=l, exact=True)
def wait_save(p): expect(p.get_by_text('Saving career…', exact=True)).to_have_count(0)

with sync_playwright() as r:
    b = r.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    p = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    p.set_default_timeout(16000)
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.goto(URL); p.evaluate('indexedDB.deleteDatabase("hardwood-dynasty-careers")'); p.goto(URL)
    button(p, 'New GM Career').click(); button(p, 'Confirm manager profile').click(); button(p, 'BSBL · Great Britain').click()
    button(p, 'View club offer: Bristol Breakers').click(); button(p, 'Accept job').click(); wait_save(p)
    button(p, 'Advance One Day').click(); wait_save(p)
    data = p.evaluate(DECODE); save = data['save']
    player = save['selectedTeamState']['roster'][3]
    # This fixture isolates the two historic camp messages; welcome mail is tested separately.
    save['careerHistory'].get('gmCommunications', {}).pop('welcome', None)
    save['careerHistory']['campResults'] = [{'season': 0, 'playerId': player['id'], 'playerName': player['name'],
        'provider': 'Harbourside Shooting Clinic', 'fee': 4000, 'status': 'no-show', 'fatigue': 0, 'moraleChange': 0, 'changes': []}]
    p.evaluate(WRITE, [data['id'], save]); p.reload(); button(p, 'Continue').click(); wait_save(p)
    first = player['name'].split(' ')[0]

    launch = p.get_by_role('button', name='Open phone, 2 new, 1 to reply', exact=True)
    expect(launch).to_have_attribute('data-alert', 'true')
    expect(p.locator('.gm-phone-launch-badge')).to_have_text('2')
    expect(p.locator('.gm-phone-toast')).to_have_count(0)
    launch.click()
    phone = p.get_by_role('dialog', name='GM phone')
    expect(phone.get_by_role('list', name='Apps')).to_be_visible()
    button(phone, 'Close phone').click()
    p.locator('.gm-phone-quick').first.click()
    expect(phone.get_by_role('heading', name='Email', exact=True)).to_be_visible()
    row = phone.get_by_role('button', name='Unread. ' + player['name'] + ': offseason camp report', exact=False)
    expect(row).to_be_visible()
    button(phone, 'Home screen').click()
    expect(phone.get_by_role('list', name='Apps').get_by_role('button')).to_have_count(4)
    expect(phone.get_by_role('navigation', name='Phone apps')).to_have_count(0)
    phone.get_by_role('button', name='Email', exact=False).first.click()
    phone.get_by_role('button', name=player['name'] + ': offseason camp report', exact=False).click()
    message = phone.get_by_role('article', name=player['name'] + ': offseason camp report')
    expect(message).to_contain_text('Hi,')
    expect(message).to_contain_text('Best,')
    expect(message).to_contain_text('Club Development Office')
    expect(message).to_contain_text('to you')

    button(phone, 'Texts').click()
    phone.get_by_role('button', name=player['name'] + ', 1 new, reply needed', exact=False).click()
    thread = phone.get_by_role('region', name='Conversation with ' + player['name'])
    expect(thread.get_by_text(player['name'] + ' is typing')).to_have_count(1)
    expect(thread.get_by_text('sorry about camp', exact=False)).to_be_visible()
    expect(thread.get_by_text(player['name'] + ' is typing')).to_have_count(0)
    thread.get_by_role('group', name='Choose your reply').get_by_role('button').first.click()
    wait_save(p)
    expect(thread.get_by_text('Delivered', exact=False)).to_be_visible()
    expect(thread.get_by_text('Awaiting reply · Advance a day')).to_be_visible()
    button(phone, 'Close phone').click()
    button(p, 'Advance One Day').click(); wait_save(p)
    toast = p.get_by_role('button', name='New text from ' + player['name'], exact=False)
    expect(toast).to_be_visible()
    toast.click()
    expect(p.locator('.gm-phone-toast')).to_have_count(0)
    expect(thread.get_by_text(player['name'] + ' is typing')).to_have_count(1)
    expect(thread.get_by_text('after practice', exact=False).or_(thread.get_by_text('more notice', exact=False))
        .or_(thread.get_by_text('before the next camp', exact=False)).or_(thread.get_by_text('straight away', exact=False))).to_be_visible()
    expect(thread.get_by_text('Read', exact=True)).to_be_visible()

    button(phone, 'View contact: ' + player['name']).click()
    card = phone.get_by_role('article', name=player['name'])
    expect(card).to_contain_text(player['position'] + ' · Bristol Breakers')
    expect(card).to_contain_text('Contract')
    button(card, 'View conversation').click()
    expect(phone.get_by_role('region', name='Conversation with ' + player['name'])).to_be_visible()
    button(phone, 'Contacts').click()
    expect(phone.get_by_role('heading', name='Contacts', exact=True)).to_be_visible()
    staff = phone.locator('.gm-contact-section button').filter(has=p.locator('[data-staff-portrait]')).first
    face = staff.locator('[data-staff-portrait]')
    expect(face.locator('[data-staff-outfit]')).to_have_attribute('data-staff-club', 'bristol-breakers')
    member_id = face.get_attribute('data-staff-portrait')
    recipe = face.get_attribute('data-face-recipe')
    staff.click()
    profile = phone.locator('.gm-contact-card [data-staff-portrait]')
    expect(profile).to_have_attribute('data-staff-portrait', member_id)
    expect(profile).to_have_attribute('data-face-recipe', recipe)
    expect(phone.locator('.gm-contact-card')).to_contain_text('No messages yet')
    print('Bristol: home screen, email letter layout, typed-in text replies with receipts and contact cards all work.')
    assert not errors, errors
    b.close()
