import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox']); p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce');p.set_default_timeout(90000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.goto(os.getenv('GAME_URL','http://127.0.0.1:4233'));button=lambda n:p.get_by_role('button',name=n,exact=True)
 for n in ['New GM Career','Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live']:button(n).click()
 button('Box Score').click();stats=p.get_by_role('region',name='Live player box score');expect(stats).to_be_visible();button('Play Next Minute').click()
 for _ in range(4):
  if any(int(e.inner_text())>0 for e in p.locator('.broadcast-team > strong').all()):break
  p.wait_for_timeout(400)
  if any(int(e.inner_text())>0 for e in p.locator('.broadcast-team > strong').all()):break
  button('Play Next Minute').click()
 p.wait_for_function("() => [...document.querySelectorAll('.broadcast-team > strong')].some(e=>Number(e.textContent)>0)",timeout=20000)
 for side,i in [('home',0),('away',1)]:
  stats.get_by_label('Stats team').select_option(side);actual=sum(int(r.locator('td').nth(1).inner_text()) for r in stats.locator('tbody tr').all());shown=int(p.locator('.broadcast-team > strong').nth(i).inner_text());assert actual==shown,(actual,shown)
 for w,h in [(1920,1080),(1280,720),(844,390)]:
  p.set_viewport_size({'width':w,'height':h});stats.get_by_label('Stats columns').select_option('shooting');expect(stats.get_by_role('columnheader',name='3P',exact=True)).to_be_visible();stats.get_by_label('Stats columns').select_option('control');expect(stats.get_by_role('columnheader',name='TOV',exact=True)).to_be_visible();
  bounds=stats.bounding_box();assert bounds and bounds['x']>=0 and bounds['y']>=0 and bounds['x']+bounds['width']<=w+1,(w,h,bounds)
  output=Path(os.getenv('LIVE_BOX_SCREENSHOT_DIR','/tmp/live-box-previews'));output.mkdir(parents=True,exist_ok=True);p.screenshot(path=str(output/f'box-{w}x{h}.png'));print(w,h,'box panel visible')
 button('Close panel').click();button('Shot chart').click();chart=p.get_by_role('region',name='Live shot chart');expect(chart).to_be_visible();assert chart.locator('[data-shot-x]').count()>0
 print('recorded shots',chart.locator('[data-shot-x]').count());p.screenshot(path=str(output/'shot-chart-844x390.png'));assert not errors,errors;b.close()
