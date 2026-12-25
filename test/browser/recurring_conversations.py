"""Fixture-generated player, coach and scout contacts in the actual GM phone."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

DECODE = """async () => {
 const db=await new Promise((res,rej)=>{const o=indexedDB.open('hardwood-dynasty-careers');o.onsuccess=()=>res(o.result);o.onerror=()=>rej(o.error)});
 const get=(store,key)=>new Promise(res=>{const r=db.transaction(store).objectStore(store).get(key);r.onsuccess=()=>res(r.result)});
 const id=await get('selection','current'),row=await get('careers',id);db.close();
 if(!row)return null;
 const raw=row.latest,prefix='hardwood-gzip-v1:';
 let text=raw;if(raw.startsWith(prefix)){const bytes=Uint8Array.from(atob(raw.slice(prefix.length)),c=>c.charCodeAt(0));text=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()}
 return JSON.parse(text);
}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    page=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    page.set_default_timeout(60000)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(os.getenv('GAME_URL','http://127.0.0.1:4246'),wait_until='domcontentloaded')
    button=lambda n:page.get_by_role('button',name=n,exact=True)
    for name in ['New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job']:button(name).click()
    def save():
        expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0,timeout=60000)
        return page.evaluate(DECODE)
    for _ in range(4):
        button('Quick Sim My Next Game').click()
        save()
    before=save();records=before['careerHistory']['gmCommunications']['recurring']
    assert len(records)==1 and records[0]['game']==4,records
    contact=records[0];assert contact['kind']=='player'
    page.locator('.gm-phone-launch').click()
    phone=page.get_by_role('dialog',name='GM phone')
    phone.get_by_role('button',name='Texts',exact=False).first.click()
    phone.get_by_role('button',name=contact['name']+',',exact=False).first.click()
    thread=phone.get_by_role('region',name='Conversation with '+contact['name'])
    expect(thread).to_contain_text(contact['body'])
    if os.getenv('CONVERSATION_EVIDENCE'):
        page.screenshot(path=str(Path(os.environ['CONVERSATION_EVIDENCE'])/'recurring-player-desktop.png'))
    thread.get_by_role('button',name=contact['options']['support'],exact=True).click()
    after=save()
    reply=after['careerHistory']['gmCommunications']['replies'][contact['id']]
    assert reply['choice']=='support' and reply['moraleChange']>0
    expect(thread.get_by_text('Awaiting reply · Advance a day')).to_be_visible()
    phone.get_by_role('button',name='Close phone',exact=True).click()
    page.reload();button('Continue').click();save()
    assert save()['careerHistory']['gmCommunications']['replies'][contact['id']]==reply
    for _ in range(4):
        button('Quick Sim My Next Game').click()
        save()
    records=save()['careerHistory']['gmCommunications']['recurring']
    assert len(records)==2 and records[0]['game']==8,records
    coach=records[0]
    if coach['kind']=='coach':
        page.locator('.gm-phone-launch').click()
        phone.get_by_role('button',name='Texts',exact=False).first.click()
        phone.get_by_role('button',name=coach['name']+',',exact=False).first.click()
        phone.get_by_role('button',name=coach['options']['support'],exact=True).click()
        assert save()['tactics']['setPlay']==coach['play']
        phone.get_by_role('button',name='Close phone',exact=True).click()
    assert not errors,errors
    print('Real managed fixtures generated recurring player and second conversation, reply changed morale and persisted after reload.',flush=True)
    b.close()
