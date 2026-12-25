"""Recorded automatic replay stays separate from the live match, including fallback.
Default deliberately disables WebGL. BROADCAST_TEST_3D=1 requires a hardware-accelerated browser.
"""
import os
from playwright.sync_api import expect, sync_playwright
URL=os.getenv('GAME_URL','http://127.0.0.1:4173')

def open_match(page):
    page.set_default_timeout(45000)
    page.goto(URL)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live'):
        page.get_by_role('button',name=name,exact=True).click()

def check(browser, width, height, force_flat):
    page=browser.new_page(viewport={'width':width,'height':height}, reduced_motion='no-preference')
    if force_flat:
        # Real unsupported graphics context; no synthetic match/tape.
        page.add_init_script("""{const native=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:native.call(this,kind,...args)}}""")
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    open_match(page)
    stage=page.get_by_role('region',name='Tactical court',exact=True).locator('.court-stage')
    if not force_flat:
        stage.get_by_role('button',name='Reduce 3D effects').click()
        expect(stage).to_have_attribute('data-dimension','3d',timeout=60000)
        stage.get_by_label('Court camera').select_option('tactical')
    else:
        expect(stage).to_have_attribute('data-dimension','flat')
        stage.get_by_label('Court camera').select_option('broadcast')
    camera=page.evaluate("localStorage.getItem('hardwood-court-camera')")
    page.get_by_label('Broadcast replays').check()
    page.get_by_label('Playback speed').select_option('Fast')
    stage.get_by_label('Court coverage').select_option('highlights')
    # Pause through the actual transport at the moment the short-lived dialog
    # appears, so a busy headless runner can inspect the same visible clip.
    page.evaluate('''() => {
      const observer=new MutationObserver(()=>{
        const speed=document.querySelector('dialog[aria-label="Broadcast replay"][open] select[aria-label="Broadcast replay speed"]');
        if(speed){speed.value='0';speed.dispatchEvent(new Event('change',{bubbles:true}));observer.disconnect();}
      });
      observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
    }''')
    page.get_by_role('button',name='Tip Off',exact=True).click()
    dialog=page.get_by_role('dialog',name='Broadcast replay')
    expect(dialog).to_be_visible(timeout=120000)
    print(f'{width}x{height}: replay opened',flush=True)
    expect(dialog.get_by_role('button',name='Skip replay')).to_be_visible()
    expect(dialog.get_by_label('Broadcast replay speed')).to_have_value('0')
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0,timeout=15000)
    board=page.locator('.broadcast-board')
    snapshot=board.inner_text()
    page.evaluate('''async () => {
      window.careerCheckpoint=()=>new Promise((resolve,reject)=>{
        const open=indexedDB.open('hardwood-dynasty-careers',1);
        open.onerror=()=>reject(open.error);
        open.onsuccess=()=>{
          const db=open.result,tx=db.transaction('careers','readonly'),r=tx.objectStore('careers').getAll();
          r.onerror=()=>reject(r.error);
          r.onsuccess=()=>resolve(JSON.stringify(r.result));
          tx.oncomplete=()=>db.close();
        };
      });
      window.replaySave=await window.careerCheckpoint();
    }''')
    index=dialog.get_attribute('data-recorded-index')
    assert index and int(index)>=0
    clip=dialog.locator('.court-stage')
    if force_flat:
        expect(clip).to_have_attribute('data-dimension','flat')
        expect(clip.get_by_label('Court camera')).to_have_value('tactical')
        expect(clip.get_by_label('Court camera').locator('option[value=corner]')).to_have_count(0)
    else:
        expect(clip).to_have_attribute('data-dimension','3d',timeout=8000)
        camera_select=clip.get_by_label('Court camera')
        assert camera_select.input_value() == 'broadcast'
        canvas=clip.locator('.court-3d canvas')
        assert canvas.bounding_box()
        expect(camera_select.locator('option[value=corner]')).to_have_count(0)
        assert page.evaluate("localStorage.getItem('hardwood-court-camera')")==camera
    page.wait_for_timeout(250)
    assert board.inner_text()==snapshot, 'The match changed during recorded replay'
    assert page.evaluate("async () => window.replaySave.length > 2 && window.replaySave === await window.careerCheckpoint()"), 'The career save changed during replay'
    assert page.evaluate("localStorage.getItem('hardwood-court-camera')")==camera
    box=dialog.get_by_role('button',name='Skip replay').bounding_box()
    assert box and box['y']>=0 and box['y']+box['height']<=height+1 and box['x']+box['width']<=width+1,box
    # Slow motion and skip are genuine transport operations. Execute both in
    # one event turn rather than letting an overloaded test runner miss a clip.
    dialog.evaluate('''node=>{
      const speed=node.querySelector('select[aria-label="Broadcast replay speed"]');
      speed.value='0.5';speed.dispatchEvent(new Event('change',{bubbles:true}));
      node.querySelector('header button').click();
    }''')
    expect(dialog).to_have_count(0)
    expect(stage.get_by_label('Court camera')).to_have_value(camera)
    # Continuous match resumes; the clip never advances or rewinds its clock.
    expect(page.get_by_role('button',name='Pause and Coach')).to_be_visible()
    page.get_by_role('button',name='Pause and Coach').click()
    assert not errors,errors
    print(f'{width}x{height}: automatic recorded clip, independent camera, frozen scoreboard, speed/skip and return passed.',flush=True)
    # Loading the existing save does not replay a previously committed minute.
    page.reload()
    page.get_by_role('button',name='Continue',exact=True).click()
    expect(dialog).to_have_count(0)
    page.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--enable-webgl'])
    if os.getenv('BROADCAST_TEST_3D')=='1': check(browser,1280,720,False)
    else: check(browser,915,412,True)
    browser.close()
