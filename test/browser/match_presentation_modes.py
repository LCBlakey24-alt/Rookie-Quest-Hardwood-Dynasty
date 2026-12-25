import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox']);p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce');p.set_default_timeout(90000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(os.getenv('GAME_URL','http://127.0.0.1:4233'));button=lambda n:p.get_by_role('button',name=n,exact=True)
 for n in ['New GM Career','Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live']:button(n).click()
 views=p.locator('.match-view').get_by_role('group',name='View');expect(views.get_by_role('button')).to_have_count(3)
 expect(p.get_by_label('Live team statistics')).to_be_visible()
 views.get_by_role('button',name='Box Score Only').click();expect(p.locator('.court-stage')).to_have_count(0)
 box=p.get_by_role('region',name='Box Score Only');expect(box).to_be_visible();button('Full court').click();button('Play Next Minute').click()
 for _ in range(4):
  p.wait_for_timeout(400)
  if any(int(e.inner_text())>0 for e in p.locator('.broadcast-team > strong').all()):break
  button('Play Next Minute').click()
 p.wait_for_function("() => [...document.querySelectorAll('.broadcast-team > strong')].some(e=>Number(e.textContent)>0)")
 expect(box.locator('meter').first).to_be_visible();assert any(float(e.get_attribute('value'))<100 for e in box.locator('meter').all())
 out=Path(os.getenv('LIVE_BOX_SCREENSHOT_DIR','/tmp/live-box-previews'));out.mkdir(parents=True,exist_ok=True)
 for w,h in [(1920,1080),(1280,720),(844,390)]:
  p.set_viewport_size({'width':w,'height':h});expect(p.get_by_label('Live team statistics')).to_be_visible();expect(box).to_be_visible();assert not p.locator('.court-stage').count();p.screenshot(path=str(out/f'box-only-{w}x{h}.png'))
  bounds=box.bounding_box();assert bounds and bounds['x']>=0 and bounds['x']+bounds['width']<=w+1,(w,h,bounds)
 tabs=p.get_by_role('navigation',name='Match panels');tabs.get_by_role('button',name='View',exact=True).click();p.locator('.match-view').get_by_role('button',name='2D Court').click();button('Close panel').click();expect(p.locator('.court-stage')).to_have_attribute('data-dimension','flat');expect(p.get_by_label('Live team statistics')).to_be_visible()
 p.set_viewport_size({'width':1280,'height':720});tabs.get_by_role('button',name='View',exact=True).click();p.locator('.match-view').get_by_role('button',name='3D Court').click();button('Close panel').click();expect(p.locator('.court-stage')).to_have_attribute('data-dimension','3d',timeout=120000);expect(p.locator('.court-3d canvas')).to_be_visible();p.screenshot(path=str(out/'real-3d-court.png'));p.locator('.court-3d canvas').evaluate("node => node.dispatchEvent(new Event('webglcontextlost',{cancelable:true}))");expect(p.locator('.court-stage')).to_have_attribute('data-dimension','flat');expect(p.get_by_label('Live team statistics')).to_be_visible()
 assert not errors,errors;print('Three presentation modes, box only has no court, real energy bars and same scoreboard through 1080p/720p/844x390.');b.close()
