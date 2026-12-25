"""Normal-size GM office fit and real controller/keyboard routes; large type reflows."""
import os
from playwright.sync_api import expect,sync_playwright
from gm_controller_reach import PAD

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
FITS="""() => {
 const root=document.scrollingElement;
 if (!document.querySelector('[data-paged-office=true]') || root.scrollHeight>innerHeight+1 || root.scrollWidth>innerWidth+1 || root.scrollTop>1)
   return {actual:[root.scrollWidth,root.scrollHeight],viewport:[innerWidth,innerHeight],scroll:root.scrollTop};
 const els=[...document.querySelectorAll('.gm-office .office-pin,.gm-office footer button,.gm-continue-dock button,.sidebar .gm-nav-group-toggle')].filter(e=>!e.disabled&&e.getClientRects().length);
 const failures=els.flatMap(e=>{
   const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   return r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1||!(e===hit||e.contains(hit))?[e.textContent.trim()]:[];
 });
 return failures.length?{failures}:null;
}"""

def exercise(browser,w,h,density):
 page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script(PAD)
 page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density','{density}')")
 page.goto(URL)
 button=lambda name:page.get_by_role('button',name=name,exact=True)
 nav=page.get_by_role('navigation',name='Main navigation')
 for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):button(name).click()
 nav.get_by_role('button',name='GM Office',exact=True).click()
 room=page.get_by_role('region',name='GM Office',exact=True)
 expect(room.locator('.office-pin')).to_have_count(8)
 expect(room.get_by_role('region',name='Club confidence').locator('meter')).to_have_count(3)
 def fits():
  page.evaluate('window.scrollTo(0,0)')
  try:page.wait_for_function(f'()=>!({FITS})()',timeout=7000)
  except Exception as error:raise AssertionError(f'{w}x{h}: {page.evaluate(FITS)}') from error
 fits()
 room.get_by_role('button',name='Club TV').focus();page.evaluate('window.padInput(0)')
 tv=page.get_by_role('dialog',name='Club TV');expect(tv).to_contain_text('Your first result')
 page.keyboard.press('Escape');expect(room.get_by_role('button',name='Club TV')).to_be_focused()
 room.get_by_role('button',name='Trophies').click();expect(page.get_by_role('dialog',name='Trophy cabinet')).to_contain_text('Before this career')
 page.get_by_role('dialog',name='Trophy cabinet').get_by_role('button',name='Close').click()
 room.get_by_role('button',name='Phone').click();button('Close phone').click()
 expect(room.get_by_role('button',name='Phone')).to_be_focused()
 fits()
 room.get_by_role('button',name='Inbox').click();expect(page.get_by_role('heading',name='Club updates')).to_be_visible()
 nav.get_by_role('button',name='GM Office',exact=True).click();fits()
 # Existing larger type/portrait route must still expose every shortcut instead of clipping.
 page.set_viewport_size({'width':390,'height':844})
 expect(room).not_to_have_attribute('data-bounded','true')
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 for pin in room.locator('.office-pin').all():pin.click(trial=True)
 assert not errors,errors
 page.close()
 print(f'{w}x{h} {density}: GM office fit, eight shortcuts, confidence, modal and controller focus, portrait reflow passed.',flush=True)

with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 exercise(browser,1280,720,'Compact')
 exercise(browser,1920,1080,'TV')
 browser.close()
