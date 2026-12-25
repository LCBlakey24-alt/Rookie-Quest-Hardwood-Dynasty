"""Actual staff directory coverage: normal landscape, complete records, filters, modal focus."""
import os,re
from playwright.sync_api import expect,sync_playwright
from gm_controller_reach import PAD

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
FITS="""() => {
 const root=document.scrollingElement;
 if (!document.querySelector('.staff-directory[data-paged=true]') || root.scrollHeight>innerHeight+1 || root.scrollWidth>innerWidth+1 || root.scrollTop>1)
   return {actual:[root.scrollWidth,root.scrollHeight],viewport:[innerWidth,innerHeight],scroll:root.scrollTop};
 const exposed=e=>!e.disabled&&e.getClientRects().length&&!e.closest('[hidden],dialog:not([open])');
 const controls=[...document.querySelectorAll('.gm-career-view :is(button,input,select),.gm-continue-dock button,.sidebar .gm-nav-group-toggle')].filter(exposed);
 const failures=controls.flatMap(e=>{
   const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   return r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||!(e===hit||e.contains(hit))?[e.getAttribute('aria-label')||e.textContent.trim()]:[];
 });
 return failures.length?{failures}:null;
}"""
MODAL="""e=>{
 const r=e.getBoundingClientRect();
 if(r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1||e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1) return {bounds:[r.x,r.y,r.width,r.height],client:[e.clientWidth,e.clientHeight],scroll:[e.scrollWidth,e.scrollHeight]};
 for(const target of e.querySelectorAll('button:not(:disabled)')){
   const b=target.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
   if(!(target===hit||target.contains(hit)))return target.textContent;
 }
 return null;
}"""

def exercise(browser,w,h,density):
 page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script(PAD)
 page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density','{density}')")
 page.goto(URL)
 button=lambda n:page.get_by_role('button',name=n,exact=True)
 nav=page.get_by_role('navigation',name='Main navigation')
 def route(group,name):
  menu=nav.get_by_role('button',name=group,exact=True)
  if menu.get_attribute('aria-expanded')=='false': menu.click()
  nav.get_by_role('button',name=name,exact=True).click()
 for n in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):button(n).click()
 route('Club','Staff');page.get_by_role('navigation',name='Staff pages').get_by_role('button',name='All Staff',exact=True).click()
 area=page.get_by_role('region',name='All staff directory')
 status=area.get_by_label('Employment')
 query=area.get_by_role('searchbox',name='Search all staff')
 sorting=area.get_by_label('Sort directory')
 pages=area.get_by_role('navigation',name='Staff members pages')
 rows=area.locator('[data-staff-profile]')
 def fits():
  page.evaluate('window.scrollTo(0,0)')
  try:page.wait_for_function(f'()=>!({FITS})()',timeout=7000)
  except Exception as error:raise AssertionError(f'{w}x{h}: {page.evaluate(FITS)}') from error
 def traverse():
  ids=[];total=int(re.findall(r'of (\d+)',pages.inner_text())[-1])
  while True:
   fits();ids+=rows.evaluate_all("rs=>rs.map(r=>r.dataset.staffProfile)")
   nxt=pages.get_by_role('button',name='Next staff members')
   if nxt.is_disabled():break
   nxt.focus();page.evaluate('window.padInput(0)')
  assert len(ids)==len(set(ids))==total,(ids,total)
  return ids
 def profile(open_control):
  ident=open_control.get_attribute('data-staff-profile')
  open_control.focus();page.evaluate('window.padInput(0)')
  modal=page.get_by_role('dialog',name='Staff profile')
  expect(modal).to_be_visible()
  expect(modal.locator('.staff-directory-ratings > span')).to_have_count(15)
  assert not modal.evaluate(MODAL),modal.evaluate(MODAL)
  page.keyboard.press('Escape')
  expect(modal).to_have_count(0)
  expect(area.locator(f'[data-staff-profile="{ident}"]')).to_be_focused()
  fits()
 fits()
 status.select_option('elsewhere');query.fill('London Lionsgate');expect(rows.first).to_contain_text('London Lionsgate');fits();profile(rows.first)
 query.fill('');status.select_option('club');expect(rows.first).to_contain_text('Bristol Breakers');fits()
 assert traverse()
 status.select_option('available');available=traverse();assert len(available)>1
 sorting.select_option('wage');fits();assert set(traverse())==set(available)
 area.get_by_label('Can afford and hire now').check();expect(status).to_have_value('available')
 expect(rows.first).to_contain_text('Free agent');fits()
 profile(rows.first)
 rows.first.click();modal=page.get_by_role('dialog',name='Staff profile')
 expect(modal).to_contain_text('within current allowance')
 modal.get_by_role('button',name='Open staff recruitment').click()
 expect(page.get_by_role('region',name='Staff Recruitment',exact=True)).to_be_visible()
 route('Recruitment','Transfer market')
 page.get_by_role('group',name='Transfer sections').get_by_role('button',name='All Staff',exact=True).click()
 fits();status.select_option('club');profile(rows.first)
 query.fill('unlikely no match');expect(rows).to_have_count(0);fits()
 query.fill('')
 page.set_viewport_size({'width':390,'height':844})
 expect(area).not_to_have_attribute('data-paged','true')
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 area.locator('details summary').first.click()
 expect(area.locator('details[open] .staff-directory-ratings > span')).to_have_count(15)
 assert not errors,errors
 page.close()
 print(f'{w}x{h} {density}: Staff and transfer directory fit, {len(available)} distinct available staff, all 15 profile ratings, filter/sort, recruitment and portrait reflow passed.',flush=True)

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 exercise(b,1280,720,'Compact')
 exercise(b,1920,1080,'TV')
 b.close()
