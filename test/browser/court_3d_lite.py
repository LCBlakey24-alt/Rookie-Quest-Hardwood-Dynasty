import os,io
from playwright.sync_api import sync_playwright,expect
from PIL import Image
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1024,'height':720},reduced_motion='reduce');p.set_default_timeout(90000)
 requests=[];errors=[];p.on('request',lambda r: requests.append(r.url));p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(os.getenv('GAME_URL','http://127.0.0.1:4230'))
 button=lambda n:p.get_by_role('button',name=n,exact=True)
 for n in ['New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live']:button(n).click()
 lite=p.locator('.match-view').get_by_role('button',name='3D Lite',exact=False)
 expect(lite).to_be_enabled();lite.click()
 stage=p.get_by_role('region',name='Tactical court',exact=True).locator('.court-stage')
 expect(stage.get_by_text('Loading 3D Lite court',exact=False)).to_be_visible(timeout=60000)
 expect(stage).to_have_attribute('data-dimension','3d',timeout=60000)
 canvas=stage.locator('.court-3d canvas');expect(canvas).to_be_visible()
 im=Image.open(io.BytesIO(canvas.screenshot())).convert('RGB').resize((64,36)).quantize(64).convert('RGB')
 assert len(im.getcolors())>12,'blank court'
 assert all('/models/crowd.' not in url for url in requests),requests
 button('Play Next Minute').click()
 expect(button('Instant replay')).to_be_enabled()
 expect(stage).to_have_attribute('data-dimension','3d')
 canvas.evaluate("node => node.dispatchEvent(new Event('webglcontextlost',{cancelable:true}))")
 expect(stage).to_have_attribute('data-dimension','flat')
 expect(stage.locator('.court-notice')).to_contain_text('could not be drawn')
 assert not errors,errors
 print('Explicit Lite loaded actual 3D without downloading spectator models, played a minute and recovered to 2D on context loss.')
 b.close()
