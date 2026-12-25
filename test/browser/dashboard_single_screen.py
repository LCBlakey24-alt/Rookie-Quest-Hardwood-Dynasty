"""Real career Dashboard at TV and desktop sizes; no hidden/clipped controls."""
import os,re
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
from gm_controller_reach import PAD

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
CAPTURE=os.getenv('DASHBOARD_SCREENSHOT_DIR')
FITS="""() => {
 const root=document.scrollingElement;
 if (!document.querySelector('[data-paged-dashboard=true]') || root.scrollHeight>innerHeight+1 || root.scrollWidth>innerWidth+1 || root.scrollTop>1)
   return {actual:[root.scrollWidth,root.scrollHeight],viewport:[innerWidth,innerHeight],scroll:root.scrollTop,tab:document.querySelector('.dashboard-sections [aria-pressed=true]')?.textContent};
 // Chromium may return layout rectangles for descendants of a closed details element.
 // Only its visible summary participates in this page's hit-target check.
 const exposed=e=>{
   if(e.disabled||!e.getClientRects().length||e.closest('[hidden],dialog:not([open])'))return false;
   for(let parent=e.parentElement;parent;parent=parent.parentElement){
     if(parent.matches('details:not([open])')&&!parent.querySelector(':scope > summary')?.contains(e))return false;
   }
   return true;
 };
 const els=[...document.querySelectorAll('.gm-career-view :is(button,select,summary,input),.gm-continue-dock button,.sidebar .gm-nav-group-toggle')].filter(exposed);
 const failures=els.flatMap(e=> {
   const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   return r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1||!(e===hit||e.contains(hit)) ? [e.getAttribute('aria-label')||e.textContent.trim()] : [];
 });
 return failures.length?{failures}:null;
}"""

def exercise(browser,w,h,density):
 page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script(PAD)
 page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density','{density}')")
 page.goto(URL)
 button=lambda name:page.get_by_role('button',name=name,exact=True)
 for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):button(name).click()
 tabs=page.get_by_role('navigation',name='Dashboard sections');expect(tabs).to_be_visible()
 def fits(name):
  page.evaluate('window.scrollTo(0,0)')
  try:page.wait_for_function(f'()=>!({FITS})()',timeout=7000)
  except Exception as error:
   if CAPTURE:
    path=Path(CAPTURE);path.mkdir(parents=True,exist_ok=True)
    page.screenshot(path=path/f'{w}x{h}-{name.lower().replace(" ","-")}-FAILED.png',full_page=False,animations='disabled')
   raise AssertionError(f'{w}x{h} {name}: {page.evaluate(FITS)}') from error
  if CAPTURE:
   path=Path(CAPTURE);path.mkdir(parents=True,exist_ok=True)
   page.screenshot(path=path/f'{w}x{h}-{name.lower().replace(" ","-")}.png',full_page=False,animations='disabled')
 def select(name):
  target=tabs.get_by_role('button',name=re.compile('^'+name))
  target.focus();page.evaluate('window.padInput(0)')
  expect(target).to_have_attribute('aria-pressed','true')
 fits('Match day')
 for name in ('Opening lineup','Routine','Club status','Tasks','Standings','Kits'):
  select(name);fits(name)
 select('Advance date')
 page.locator('.gm-career-view summary',has_text='Advance calendar').click()
 expect(button('Advance one week')).to_be_visible();fits('Advance date')
 select('Standings')
 pages=page.get_by_role('navigation',name='Teams pages')
 rows=page.get_by_role('table',name='League standings').locator('tbody tr th')
 total=int(re.findall(r'of (\d+)',pages.inner_text())[-1]);seen=[]
 while True:
  seen.extend(rows.all_inner_texts());fits('Standings')
  next_page=pages.get_by_role('button',name='Next teams')
  if next_page.is_disabled():break
  next_page.focus();page.evaluate('window.padInput(0)')
 assert len(seen)==len(set(seen))==total,(seen,total)
 # Continue from another tab must open Match day and the original simulation still works.
 page.get_by_role('link',name='Skip to match day').focus();page.keyboard.press('Enter')
 expect(tabs.get_by_role('button',name='Match day',exact=True)).to_have_attribute('aria-pressed','true')
 expect(button('Quick Sim My Next Game')).to_be_visible()
 button('Quick Sim My Next Game').click()
 expect(tabs.get_by_role('button',name='Form',exact=True)).to_be_visible(timeout=30000)
 select('Form');fits('Form')
 select('Match day');fits('Next match')
 assert not errors,errors
 page.reload()
 page.get_by_role('button',name=re.compile('Continue')).first.click()
 expect(button('Quick Sim My Next Game')).to_be_visible()
 fits('Reload')
 print(f'{w}x{h} {density}: dashboard tabs, {total} unique standings rows, controller input, match settlement and reload passed.',flush=True)
 page.close()

with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 exercise(browser,1280,720,'Compact')
 exercise(browser,1920,1080,'TV')
 browser.close()
