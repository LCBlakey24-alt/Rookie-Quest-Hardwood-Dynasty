"""Disposable Academy career: parent reviews, staff delegation and cold reload."""
import os
from playwright.sync_api import expect, sync_playwright

URL=os.getenv('GAME_URL','http://127.0.0.1:4288')
READ="""() => new Promise((resolve,reject)=>{
 const open=indexedDB.open('hardwood-dynasty-careers');
 open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{
  const db=open.result, tx=db.transaction(['careers','selection']);
  tx.onerror=()=>reject(tx.error);
  const current=tx.objectStore('selection').get('current');
  current.onsuccess=()=>{
   const row=tx.objectStore('careers').get(current.result);
   tx.oncomplete=()=>{db.close();resolve(row.result?.latest)};
  };
 };
}).then(async raw=>{
 if(!raw) throw Error('No selected save');
 const prefix='hardwood-gzip-v1:';
 if(!raw.startsWith(prefix)) return JSON.parse(raw);
 const stream=new Blob([Uint8Array.from(atob(raw.slice(prefix.length)),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'));
 return JSON.parse(await new Response(stream).text());
})"""

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    page=browser.new_page(viewport={'width':1440,'height':900},reduced_motion='reduce')
    page.set_default_timeout(30000)
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    nav=page.get_by_role('navigation',name='Main navigation')
    def open_academy():
        group=nav.get_by_role('button',name='Squad',exact=True)
        if group.get_attribute('aria-expanded')=='false': group.click()
        nav.get_by_role('button',name='Roster',exact=True).click()
        button('Academy & Youth Players').click()
        panel=page.get_by_label('Parent and guardian reviews',exact=True)
        expect(panel).to_be_visible()
        return panel
    page.goto(URL)
    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    panel=open_academy()
    player=panel.get_by_role('combobox',name='Academy guardian player')
    options=player.locator('option').all_text_contents()
    assert len(options)==2 and all('Age 16' in option or 'Age 17' in option for option in options), options
    first=player.input_value()
    before=panel.inner_text()
    plan='balanced' if 'Education and travel' in before or 'Guardian concern: Wellbeing' in before else 'development'
    panel.get_by_role('combobox',name='Academy guardian response').select_option(plan)
    panel.get_by_role('button',name='Hold guardian review').click()
    expect(panel).to_contain_text('Review completed this season.')
    expect(panel).to_contain_text('Family trust: 70/100')
    expect(panel).to_contain_text('Player morale +4')
    expect(panel.get_by_role('button',name='Hold guardian review')).to_have_count(0)
    player.select_option(index=1)
    second=player.input_value()
    lead=panel.get_by_role('combobox',name='Academy guardian meeting lead')
    coach=lead.locator('option').nth(1).get_attribute('value')
    assert coach and coach!='GM'
    lead.select_option(coach)
    panel.get_by_role('combobox',name='Academy guardian response').select_option('balanced')
    panel.get_by_role('button',name='Hold guardian review').click()
    expect(panel).to_contain_text('Review completed this season.')
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
    saved=page.evaluate(READ)
    ledger=saved['careerHistory']['britishAcademy']['guardians']['reviews']
    assert {row['playerId'] for row in ledger}=={first,second},ledger
    assert next(row for row in ledger if row['playerId']==second)['lead']==coach,ledger
    page.reload()
    button('Continue').click()
    panel=open_academy()
    expect(panel).to_contain_text('0 pending')
    panel.get_by_role('combobox',name='Academy guardian player').select_option(first)
    expect(panel).to_contain_text('Review completed this season.')
    expect(panel).to_contain_text('Family trust: 70/100')
    expect(panel.get_by_role('button',name='Hold guardian review')).to_have_count(0)
    assert not errors,errors
    browser.close()
    print('Academy guardian reviews: minors-only, direct and real youth coach delegation, persisted trust/morale and cold reload passed.')
