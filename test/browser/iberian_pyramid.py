"""Browser regression for rival workload; run against a built Hardwood preview."""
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

def start(page, league, club):
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, league).click()
    button(page, 'View club offer: ' + club).click()
    button(page, 'Accept job').click()
    wait_save(page)

def export_career(page, club):
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    with page.expect_download() as download:
        button(page, 'Export ' + club).click()
    file = Path(download.value.path()).read_bytes()
    button(page, 'Open ' + club).click()
    return file

def import_career(page, file, name):
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    page.get_by_label('Import a save file').set_input_files({'name':'save.json','mimeType':'application/json','buffer':file})
    page.get_by_label('Career name').fill(name)
    button(page, 'Import and continue').click()

fixtures = Path(os.environ.get('IBERIAN_BROWSER_FIXTURES','/tmp/hw-iberian-browser-fixtures'))

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    for original,destination in [('IBL','IB2'),('IB2','IBL')]:
        context=browser.new_context(viewport={'width':1280,'height':720})
        page=context.new_page()
        page.set_default_timeout(17000)
        faults=[]
        page.on('pageerror',lambda error:faults.append(str(error)))
        page.on('dialog',lambda dialog:dialog.accept())
        page.goto(URL)
        button(page,'Load Game').click()
        page.get_by_label('Import a save file').set_input_files(str(fixtures/(original+'.json')))
        page.get_by_label('Career name').fill(original+' rollover smoke')
        button(page,'Import and continue').click()
        wait_save(page)
        saved=page.evaluate(READ)
        player=saved['selectedTeamState']['roster'][0]
        button(page,'Open Season Summary').click()
        button(page,'Start Season 2').click()
        expect(page.get_by_role('status').filter(has_text='Same club, new fixtures.')).to_be_visible()
        wait_save(page)
        next_save=page.evaluate(READ)
        moving=next_save['careerHistory']['iberianPyramid']
        assert saved['selectedTeamId'] == next_save['selectedTeamId']
        assert next_save['selectedTeamId'] in moving[destination]
        assert 36==len(set(moving['IBL']+moving['IB2']))
        assert next_save['selectedTeamState']['roster'][0]['id']==player['id']
        assert next_save['selectedTeamState']['roster'][0]['contract']['yearsRemaining']==2
        assert len(next_save['careerHistory']['iberianLastMovement']['moves'])==4
        page.reload()
        button(page,'Continue').click()
        button(page,'League').click()
        panel=page.get_by_label('Iberian league system',exact=True)
        expect(panel.get_by_text('Season 1 movement')).to_be_visible()
        expect(panel.get_by_text('Relegated to '+destination if original=='IBL' else 'Promoted to '+destination,exact=False).first).to_be_visible()
        expect(page.get_by_role('heading',name=destination+' standings',exact=True)).to_be_visible()
        button(page,'Dashboard').click()
        button(page,'Quick Sim My Next Game').click()
        wait_save(page)
        played=page.evaluate(READ)
        assert played['results'][-1]['fixtureId'].startswith(destination.lower()+'-s2-')
        assert not faults,faults
        print(f'{original} → {destination}: same club and signed player after reload, correct new-tier game.',flush=True)
        context.close()

    context=browser.new_context(viewport={'width':1920,'height':1080})
    page=context.new_page()
    start(page,'BSBL · Great Britain','Bristol Breakers')
    button(page,'Free Agents').click()
    academy=page.get_by_label('Club Academy',exact=True)
    expect(academy.get_by_text('4 registered',exact=False)).to_be_visible()
    cards=academy.get_by_role('article')
    prospect=cards.filter(has_text='Age 18 · Joined academy').first
    name=prospect.get_attribute('aria-label')
    button(prospect,'Scout academy prospect '+name).click()
    expect(prospect.get_by_text('Scout estimates, not confirmed ratings.')).to_be_visible()
    promote=button(prospect,'Promote academy prospect '+name)
    if not promote.is_enabled():
        button(page,'Contracts').click()
        page.get_by_role('button',name='Release',exact=True).and_(page.locator('button:enabled')).first.click()
        button(page,'Free Agents').click()
    button(prospect,'Promote academy prospect '+name).click()
    wait_save(page)
    after=page.evaluate(READ)
    assert any(p['name']==name and p['id'].startswith('brit-academy-') for p in after['selectedTeamState']['roster'])
    assert len(after['careerHistory']['britishAcademy']['promotions'])==1
    page.reload()
    button(page,'Continue').click()
    button(page,'Free Agents').click()
    expect(academy.get_by_text('Promoted this season:',exact=False)).to_contain_text(name)
    print(f'Bristol: scouted and promoted {name}; prospect leaves academy and remains on senior roster after reload.')
    browser.close()
