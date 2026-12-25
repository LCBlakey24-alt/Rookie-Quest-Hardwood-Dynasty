"""Run against the built preview. Verifies scheduling, choosing evidence, and voting after a saved briefing."""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:8831/')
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
 const stream = new Blob([Uint8Array.from(atob(raw.slice(prefix.length)), c => c.charCodeAt(0))])
   .stream().pipeThrough(new DecompressionStream('gzip'));
 return JSON.parse(await new Response(stream).text());
})"""

def button(page, label):
    return page.get_by_role('button', name=label, exact=True)

def wait_save(page):
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)

def open_desk(page):
    button(page,'Board & Finance').click()
    return page.get_by_role('region',name='Governor briefing',exact=True)

def saved_governor(page):
    wait_save(page)
    save=page.evaluate(READ)
    return save['careerHistory']['nablGovernors'][save['selectedTeamId']],save

def start(browser):
    context=browser.new_context(viewport={'width':1280,'height':720})
    page=context.new_page()
    page.set_default_timeout(10000)
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(URL)
    button(page,'New GM Career').click(); button(page,'Confirm manager profile').click()
    button(page,'NABL · US & Canada').click()
    button(page,'View club offer: Chicago Railhawks').click()
    button(page,'Accept job').click()
    wait_save(page)
    return page,context,errors

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    page,context,errors=start(browser)
    button(page,'League').click()
    button(page,'Open governor briefing desk').click()
    desk=page.get_by_role('region',name='Governor briefing',exact=True)
    appointment=desk.locator('label').filter(has_text='Governor appointment').locator('select')
    appointment.select_option(index=1)
    button(page,'Book governor briefing').click()
    first,_=saved_governor(page)
    assert first['booking']['day']==1
    appointment.select_option(label=next(o.inner_text() for o in appointment.locator('option').all() if 'Prep slot 4' in o.inner_text()))
    button(page,'Reschedule governor briefing').click()
    moved,_=saved_governor(page)
    assert moved['booking']['day']==3 and moved['booking']['date']>first['booking']['date']
    calendar=page.get_by_role('region',name='Club calendar')
    expect(calendar.get_by_text('Governor:',exact=False)).to_have_count(1)
    page.reload()
    button(page,'Continue').click()
    desk=open_desk(page)
    expect(desk.get_by_label('Booked governor briefing')).to_contain_text('Prep slot 4')
    button(page,'Dashboard').click()
    for _ in range(3):
        button(page,'Advance Prep Slot').click()
    # On the briefing's slot Continue opens the briefing and never advances past it.
    expect(button(page,'Advance Prep Slot')).to_have_count(0)
    expect(button(page,'Go to governor briefing')).to_be_visible()
    button(page,'Open governor briefing').click()
    desk.get_by_label('Briefing evidence',exact=False).select_option('Roster outlook')
    expect(desk.get_by_text('Evidence ready.',exact=False)).to_be_visible()
    button(page,'Attend governor briefing').click()
    expect(desk.get_by_role('status')).to_contain_text('Attended.')
    office,save=saved_governor(page)
    assert office['trust'] in (53,58) and office['last']['strength'] in (5,12)
    assert office['last']['brief']['stance']=='Support'
    assert save['managerRoutine']['training']=='manager'
    assert save['managerRoutine']['completed'][-1]['owner']=='staff'
    assert not errors,errors
    context.close()

    page,context,errors=start(browser)
    desk=open_desk(page)
    button(page,'Book governor briefing').click()
    wait_save(page)
    button(page,'Dashboard').click()
    button(page,'Quick Sim My Next Game').click()
    desk=open_desk(page)
    expect(desk.get_by_role('status')).to_contain_text('Missed.')
    page.reload()
    button(page,'Continue').click()
    desk=open_desk(page)
    expect(desk.get_by_role('status')).to_contain_text('Trust -5')
    assert saved_governor(page)[0]['trust']==45
    assert not errors,errors
    context.close()

    # Skipping by hand: Continue leads to the briefing, and only its own Skip button records the no-show.
    page,context,errors=start(browser)
    desk=open_desk(page)
    button(page,'Book governor briefing').click()
    booking,save=saved_governor(page)
    button(page,'Dashboard').click()
    for _ in range(booking['booking']['day']-save['managerRoutine']['day']):
        button(page,'Advance Prep Slot').click()
    button(page,'Go to governor briefing').click()
    expect(desk.get_by_label('Booked governor briefing')).to_be_in_viewport()
    expect(page.locator('.gm-continue')).to_have_count(0)
    button(page,'Skip briefing').click()
    expect(desk.get_by_role('status')).to_contain_text('Missed.')
    office,save=saved_governor(page)
    assert office['trust']==45 and 'booking' not in office and save['managerRoutine']['day']==booking['booking']['day']+1
    expect(button(page,'Advance Prep Slot')).to_be_visible()
    page.reload()
    button(page,'Continue').click()
    desk=open_desk(page)
    expect(desk.get_by_role('status')).to_contain_text('Trust -5')
    assert saved_governor(page)[0]==office
    assert not errors,errors
    context.close()

    context=browser.new_context(viewport={'width':1280,'height':720})
    page=context.new_page()
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(URL)
    button(page,'Load Game').click()
    page.get_by_label('Import a save file').set_input_files(os.environ['HARDWOOD_GOVERNOR_BALLOT_FIXTURE'])
    page.get_by_label('Career name').fill('Governor ballot QA')
    button(page,'Import and continue').click()
    button(page,'Summary').click()
    council=page.get_by_role('article',name='Board of Governors meeting')
    expect(council.get_by_text('Your briefing argued to support the motion.',exact=False)).to_be_visible()
    council.get_by_label('GM recommendation').select_option('Support')
    button(page,'Send advice and hold vote').click()
    expect(council.get_by_text('Your earlier briefing supported this recommendation.',exact=False)).to_be_visible()
    wait_save(page)
    page.reload()
    button(page,'Continue').click()
    button(page,'Summary').click()
    expect(council.get_by_text('Your earlier briefing supported this recommendation.',exact=False)).to_be_visible()
    assert page.evaluate(READ)['careerHistory']['nablCouncil'][0]['briefingUsed'] is True
    print('Chicago: rescheduled without stale calendar entry, briefing survived reload, attendance changed practice, Continue opened the due briefing, quick and manual skips each charged once; finals ballot retained the supporting briefing.')
