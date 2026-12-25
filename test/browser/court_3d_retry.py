"""A temporary context failure must not permanently lock the 3D choice."""
import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='no-preference');p.set_default_timeout(60000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("""window.blockGraphics=true;const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(window.blockGraphics&&type==='webgl2')return null;return old.call(this,type,...args)}""")
 p.goto(os.getenv('GAME_URL','http://127.0.0.1:4222'))
 button=lambda n:p.get_by_role('button',name=n,exact=True)
 for n in ['New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live']:button(n).click()
 panel=p.locator('.match-view')
 select3d=panel.get_by_role('button',name='3D Court')
 expect(select3d).to_be_disabled()
 button('Retry 3D check').click();expect(select3d).to_be_disabled();expect(p.get_by_text('WebGL 2 is still unavailable',exact=False)).to_be_visible()
 p.evaluate('window.blockGraphics=false');button('Retry 3D check').click();expect(select3d).to_be_enabled()
 select3d.click();expect(p.locator('.court-stage')).to_have_attribute('data-dimension','3d',timeout=60000)
 # A running match must remain controllable with a visible nonblank court.
 p.get_by_label('Playback speed').select_option('Slow')
 button('Tip Off').click()
 expect(button('Pause and Coach')).to_be_visible(timeout=60000)
 expect(p.locator('.court-stage')).to_have_attribute('data-dimension','3d')
 expect(p.get_by_role('combobox', name='Pace', exact=True)).to_be_enabled()
 # A graphics loss must leave a working 2D match, not a blank page.
 p.locator('.court-3d canvas').evaluate("node => node.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))")
 expect(p.locator('.court-stage')).to_have_attribute('data-dimension','flat')
 expect(p.locator('.court-notice')).to_contain_text('could not be drawn')
 expect(button('Pause and Coach')).to_be_visible()
 expect(p.get_by_role('combobox',name='Pace',exact=True)).to_be_enabled()
 assert not errors,errors
 print('Unavailable probe safely fell back to 2D, retry re-enabled and actually rendered 3D after context support returned.')
 b.close()
