"""A real saved club's decorative 3D practice render never writes career state."""
import os
from playwright.sync_api import expect,sync_playwright
URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
READ="""() => new Promise((resolve,reject)=>{
 const opened=indexedDB.open('hardwood-dynasty-careers');
 opened.onerror=()=>reject(opened.error);
 opened.onsuccess=()=>{
  const db=opened.result,tx=db.transaction(['careers','selection']);
  tx.onerror=()=>reject(tx.error);
  const selected=tx.objectStore('selection').get('current');
  selected.onsuccess=()=>{const row=tx.objectStore('careers').get(selected.result);tx.oncomplete=()=>{db.close();resolve(row.result?.latest)}};
 };
})"""
os.makedirs('/tmp/hardwood-practice-previews',exist_ok=True)
def career(page):
    page.goto(URL)
    expect(page.locator('.hd-practice-menu')).to_have_count(0)
    for name in ('New GM Career','Confirm manager profile','View club offer: Bristol Breakers','Accept job'):
        page.get_by_role('button',name=name,exact=True).click()
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
    page.get_by_role('button',name='Main menu',exact=True).first.click()
    expect(page.get_by_role('button',name='Continue',exact=True)).to_be_visible()
    area=page.locator('.hd-practice-menu')
    expect(area).to_have_attribute('data-club','bristol-breakers')
    expect(area.locator('img')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    return area
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for mode,motion in [('Static','no-preference'),('3D','reduce'),('3D','no-preference')]:
        page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion=motion)
        page.set_default_timeout(15000)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("localStorage.setItem('hardwood-display-settings-v1',JSON.stringify({playIntro:false,practiceBackground:"+repr(mode)+"}))")
        area=career(page)
        if mode=='3D' and motion=='no-preference':
            expect(area).to_have_attribute('data-practice-mode','3d',timeout=60000)
            canvas=area.locator('canvas')
            expect(canvas).to_be_visible()
            assert canvas.evaluate('(el)=>el.width>10&&el.height>10')
            actors=area.locator('.hd-practice-3d')
            home=actors.get_attribute('data-home').split(','); away=actors.get_attribute('data-away').split(',')
            assert len(home)>=2 and len(home)==len(away) and not set(home)&set(away)
            page.screenshot(path='/tmp/hardwood-practice-previews/actual-practice.png')
        else:
            page.wait_for_timeout(1600)
            expect(area).to_have_attribute('data-practice-mode','static')
            expect(area.locator('canvas')).to_have_count(0)
            page.screenshot(path='/tmp/hardwood-practice-previews/static-'+motion+'.png')
        page.wait_for_timeout(700)
        before=page.evaluate(READ)
        assert before,'expected an actual saved career'
        page.wait_for_timeout(1800)
        assert page.evaluate(READ)==before,'menu background wrote a career checkpoint'
        page.get_by_role('button',name='Continue',exact=True).click()
        expect(page.locator('.hd-practice-menu')).to_have_count(0)
        assert not errors,errors
        page.close()
        print('title practice',mode,motion,'passed')
    browser.close()
