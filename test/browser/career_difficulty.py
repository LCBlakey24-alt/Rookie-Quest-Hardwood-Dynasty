"""Career difficulty selection, persistence and actual rival tactic snapshot."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
DECODE="""async () => {
 const db=await new Promise((res,rej)=>{const o=indexedDB.open('hardwood-dynasty-careers');o.onsuccess=()=>res(o.result);o.onerror=()=>rej(o.error)});
 const get=(store,key)=>new Promise(res=>{const r=db.transaction(store).objectStore(store).get(key);r.onsuccess=()=>res(r.result)});
 const id=await get('selection','current'),row=await get('careers',id);db.close();
 if(!row)return null;
 const raw=row.latest,prefix='hardwood-gzip-v1:';let text=raw;
 if(raw.startsWith(prefix)){const bytes=Uint8Array.from(atob(raw.slice(prefix.length)),c=>c.charCodeAt(0));text=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text()}
 return JSON.parse(text);
}"""
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    for w,h,mobile in [(1280,720,False),(915,412,True)]:
        p=b.new_page(viewport={'width':w,'height':h},is_mobile=mobile,has_touch=mobile,reduced_motion='reduce')
        p.set_default_timeout(60000)
        errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(os.getenv('GAME_URL','http://127.0.0.1:4250'),wait_until='domcontentloaded')
        button=lambda n:p.get_by_role('button',name=n,exact=True)
        button('New GM Career').click(); button('Confirm manager profile').click()
        difficulty=p.get_by_role('combobox',name='Career difficulty')
        expect(difficulty).to_have_value('Sixth Man')
        assert difficulty.locator('option').all_text_contents()==['Rookie','Sixth Man','All-Star','MVP','Hall of Fame']
        difficulty.select_option('Rookie')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        if os.getenv('DIFFICULTY_EVIDENCE'):
            p.screenshot(path=str(Path(os.environ['DIFFICULTY_EVIDENCE'])/f'difficulty-selection-{w}.png'))
        button('View club offer: Bristol Breakers').click()
        expect(difficulty).to_have_value('Rookie')
        if mobile:
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
            p.close();continue
        button('Accept job').click()
        expect(p.get_by_text('Saving career…',exact=True)).to_have_count(0,timeout=60000)
        save=p.evaluate(DECODE);assert save['careerHistory']['difficulty']=='Rookie'
        expect(p.locator('.gm-league-caption')).to_contain_text('Rookie')
        p.reload();button('Continue').click()
        expect(p.locator('.gm-league-caption')).to_contain_text('Rookie')
        button('Sim to Half-Time').click()
        expect(p.get_by_text('Saving career…',exact=True)).to_have_count(0,timeout=60000)
        saved=p.evaluate(DECODE)
        match=saved['pendingMatch']['match']
        rival=match['away'] if match['home']['team']['id']==saved['selectedTeamId'] else match['home']
        assert rival['tactics']['pace']=='Balanced' and rival['tactics']['offensiveFocus']=='Balanced',rival['tactics']
        assert saved['careerHistory']['difficulty']=='Rookie'
        assert not errors,errors
        print('Desktop: selected Rookie, saved/reloaded, actual rival uses balanced plan.',flush=True)
        p.close()
    b.close()
    print('Landscape phone: all five named options and club offer retain selection without horizontal clipping.',flush=True)
