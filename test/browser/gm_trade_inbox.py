"""Browser regression for the BSBL trade conversation in the GM inbox; run against a built Hardwood preview."""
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

def button(scope, label):
    return scope.get_by_role('button', name=label, exact=True)

def wait_save(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)

def start(page):
    page.goto(URL)
    page.evaluate('indexedDB.deleteDatabase("hardwood-dynasty-careers")')
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'BSBL · Great Britain').click()
    button(page, 'View club offer: Bristol Breakers').click()
    button(page, 'Accept job').click()
    wait_save(page)

def offer(page, outgoing):
    button(page, 'Trade Centre').click()
    form = page.get_by_role('group', name='Propose a player swap')
    form.get_by_role('combobox', name='Other club').select_option('glasgow-giants')
    form.get_by_role('combobox', name='Offer player').select_option(outgoing)
    form.get_by_role('combobox', name='Request player').select_option('glasgow-8')
    button(page, 'Send trade offer').click()
    expect(page.get_by_label('Current offer')).to_contain_text('Awaiting their reply')

def next_day(page):
    button(page, 'Dashboard').click()
    button(page, 'Advance One Day').click()
    wait_save(page)

def open_trade_email(page, subject):
    page.locator('.gm-phone-quick').first.click()
    phone = page.locator('dialog.gm-phone-dialog')
    phone.get_by_role('button', name=subject).first.click()
    return phone, phone.get_by_role('region', name='Trade conversation: ', exact=False)

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.set_default_timeout(16000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    # Accepted offer: scout, medical and confirmation from the phone thread.
    start(page)
    button(page, 'Staff').click()
    button(page, 'Staff Recruitment').click()
    button(page, 'Hire Elin Morgan').click()
    offer(page, 'bristol-1')
    expect(page.locator('details.trade-correspondence')).to_contain_text('Awaiting reply')
    next_day(page)
    phone, thread = open_trade_email(page, 'Trade accepted in principle')
    expect(thread).to_contain_text('happy to agree the swap in principle')
    expect(thread).to_contain_text('Regards,')
    expect(thread).to_contain_text('Not independently verified')
    steps = thread.get_by_role('group', name='Next steps for this offer')
    steps.get_by_role('button', name='to check the claim').click()
    expect(thread).to_contain_text('Scouting opinion', ignore_case=True)
    steps.get_by_role('button', name='Ask Elin Morgan for a medical').click()
    wait_save(page)
    medical = page.evaluate(READ)['careerHistory']['clubTradeOffer']['medical']
    assert medical['kind'] in ('cleared', 'refused'), medical
    if medical['kind'] == 'cleared':
        expect(thread).to_contain_text('Cleared for a normal workload', ignore_case=True)
        button(steps, 'Confirm player swap').dblclick()
        wait_save(page)
        saved = page.evaluate(READ)
        assert len(saved['careerHistory']['completedClubTrades']) == 1, saved['careerHistory']['completedClubTrades']
        assert saved['careerHistory']['clubTradeOffer']['closed'] == 'completed'
        expected = 'Trade registered.'
    else:
        expect(thread).to_contain_text('Inspection refused', ignore_case=True)
        expect(button(steps, 'Confirm player swap')).to_have_count(0)
        expected = 'withdrew after the inspection request'
    page.keyboard.press('Escape')
    page.reload()
    button(page, 'Continue').click()
    button(page, 'Trade Centre').click()
    history = page.locator('details.trade-correspondence')
    expect(history).to_contain_text(expected)
    assert history.get_by_text(expected).count() == 1
    print('Bristol: phone thread carried scout, ' + medical['kind'] + ' medical and one outcome through reload.')

    # Counter: revisit terms loads the rival's requested player, and walking away is final.
    start(page)
    offer(page, 'bristol-2')
    next_day(page)
    phone, thread = open_trade_email(page, 'Counteroffer received')
    reply = page.evaluate(READ)['careerHistory']['clubTradeOffer']['reply']
    assert reply['kind'] == 'counter', reply
    thread.get_by_role('button', name='Revisit terms with ' + reply['outgoingName'], exact=True).click()
    form = page.get_by_role('group', name='Propose a player swap')
    expect(form.get_by_role('combobox', name='Other club')).to_have_value('glasgow-giants')
    expect(form.get_by_role('combobox', name='Offer player')).to_have_value(reply['outgoingId'])
    expect(form.get_by_role('combobox', name='Request player')).to_have_value('glasgow-8')
    button(page, 'Withdraw offer').click()
    wait_save(page)
    assert page.evaluate(READ)['careerHistory']['clubTradeOffer']['closed'] == 'withdrawn'
    expect(page.locator('details.trade-correspondence')).to_contain_text('You walked away from this offer.')
    print('Bristol: counter loaded the requested player and withdrawal closed the offer.')
    assert not errors, errors
    browser.close()
