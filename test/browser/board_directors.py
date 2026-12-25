"""Run against a built Hardwood preview. Checks skip, delegation, attendance and saves."""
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

def open_board(page):
    button(page,'Board & Finance').click()
    return page.get_by_role('region',name='Board directors',exact=True)

def start(browser):
    context=browser.new_context(viewport={'width':1280,'height':720})
    page=context.new_page()
    page.set_default_timeout(8000)
    errors=[]
    page.on('pageerror', lambda error:errors.append(str(error)))
    page.on('dialog',lambda dialog:dialog.accept())
    page.goto(URL)
    button(page,'New GM Career').click(); button(page,'Confirm manager profile').click()
    button(page,'View club offer: Bristol Breakers').click()
    button(page,'Accept job').click()
    wait_save(page)
    return page,context,errors

def book(page, day='Tuesday', director='finance'):
    panel=open_board(page)
    name=panel.get_by_role('article',name=director.capitalize()+' director').locator('strong').inner_text()
    button(page,f'Book {director} director · {day}').click()
    expect(panel.get_by_label('Scheduled board meeting')).to_contain_text('Meeting confirmed.')
    expect(page.get_by_role('region',name='Club calendar')).to_contain_text('Board: '+name)
    wait_save(page)
    return panel

def saved_office(page):
    wait_save(page)
    return page.evaluate(READ)['careerHistory']['boardDirectors']['bristol-breakers']

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    page,context,errors=start(browser)
    button(page,'Dashboard').click()
    page.locator('label').filter(has_text='Tuesday practice').locator('select').select_option('Offense')
    panel=book(page)
    page.reload()
    button(page,'Continue').click()
    panel=open_board(page)
    expect(panel.get_by_label('Scheduled board meeting')).to_contain_text('Meeting confirmed.')
    button(page,'Dashboard').click()
    button(page,'Advance One Day').click()
    button(page,'Open board meeting').click()
    page.get_by_label('Bring evidence on').select_option('Payroll')
    button(page,'Attend meeting').click()
    expect(panel.get_by_role('status')).to_contain_text('Attended.')
    expect(panel.get_by_role('status')).to_contain_text('Trust +8')
    assert saved_office(page)['trust']=={'finance':58,'development':50}
    save=page.evaluate(READ)
    assert save['managerRoutine']['training']=='manager'
    assert save['managerRoutine']['completed'][0]['owner']=='staff'
    assert save['managerRoutine']['completed'][0]['focus']!='Offense'
    assert save['managerRoutine']['planned']['tuesday']=='Offense'
    expect(panel.get_by_text('Confidence from director trust: +3',exact=True)).to_be_visible()
    button(page,'Book development director · Thursday').click()
    button(page,'Dashboard').click()
    button(page,'Advance One Day').click()
    button(page,'Open board meeting').click()
    button(page,'Send club secretary').click()
    expect(panel.get_by_role('status')).to_contain_text('Delegated.')
    assert saved_office(page)['trust']=={'finance':58,'development':50}
    assert page.evaluate(READ)['managerRoutine']['completed'][-1]['owner']=='manager'
    assert not errors,errors
    context.close()

    for mode in ['Quick Sim My Next Game','Advance One Day']:
        page,context,errors=start(browser)
        panel=book(page)
        button(page,'Dashboard').click()
        button(page,mode).click()
        if mode=='Advance One Day':
            # On the meeting's day Continue opens the meeting. Only its own Skip button moves past it.
            expect(button(page,'Advance One Day')).to_have_count(0)
            button(page,'Go to board meeting').click()
            expect(panel.get_by_label('Scheduled board meeting')).to_be_in_viewport()
            expect(page.locator('.gm-continue')).to_have_count(0)
            button(page,'Skip meeting').click()
        panel=open_board(page)
        expect(panel.get_by_role('status')).to_contain_text('Missed.')
        page.reload()
        button(page,'Continue').click()
        panel=open_board(page)
        expect(panel.get_by_role('status')).to_contain_text('Trust -5')
        office=saved_office(page)
        assert office['trust']['finance']==45 and len(office['recent'])==1
        assert not errors,errors
        context.close()
    print('Bristol: dated meeting survived reload; attending changed practice, delegation preserved control, quick and manual skips each recorded one no-show.')
