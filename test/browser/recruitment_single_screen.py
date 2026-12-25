"""Actual recruitment pages, bounded profile sections and scouting fog at TV/desktop sizes."""
import os,re
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
from gm_controller_reach import PAD
URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
CAPTURE=os.getenv('RECRUITMENT_SCREENSHOT_DIR')
FITS="""() => {
 const modal=document.querySelector('dialog.world-player-profile[open]'), root=modal||document.scrollingElement;
 if(modal ? root.scrollHeight>root.clientHeight+1||root.scrollWidth>root.clientWidth+1||root.scrollTop>1 : root.scrollHeight>innerHeight+1||root.scrollWidth>innerWidth+1||root.scrollTop>1)
   return {modal:!!modal,actual:[root.scrollWidth,root.scrollHeight],client:[root.clientWidth,root.clientHeight],viewport:[innerWidth,innerHeight],scroll:root.scrollTop};
 const scope=modal||document.querySelector('.gm-career-view');
 const els=[...scope.querySelectorAll('button,select,input,summary')].filter(e=>!e.disabled&&e.getClientRects().length);
 const failures=els.flatMap(e=> {
   const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   return r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1||!(e===hit||e.contains(hit)) ? [e.getAttribute('aria-label')||e.textContent.trim()] : [];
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
 for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):button(name).click()
 nav=page.get_by_role('navigation',name='Main navigation')
 expect(nav).to_be_visible()
 expect(nav.get_by_role('button',name='Dashboard',exact=True)).to_have_attribute('aria-current','page')
 expect(nav.get_by_role('button',name='Front office',exact=True)).to_have_attribute('aria-expanded','true')
 recruitment=nav.get_by_role('button',name='Recruitment',exact=True)
 if recruitment.get_attribute('aria-expanded')=='false':recruitment.click()
 expect(recruitment).to_have_attribute('aria-expanded','true')
 target=nav.get_by_role('button',name='Transfer market',exact=True)
 expect(target).to_be_visible();target.click()
 expect(target).to_have_attribute('aria-current','page')
 button('All Players').click()
 directory=page.get_by_role('region',name='World player directory')
 expect(directory).to_be_visible()
 def fits(name,capture=True):
  page.evaluate("window.scrollTo(0,0);const d=document.querySelector('dialog.world-player-profile[open]');if(d)d.scrollTop=0")
  try:page.wait_for_function(f'()=>!({FITS})()',timeout=7000)
  except Exception as error:
   if CAPTURE:
    path=Path(CAPTURE);path.mkdir(parents=True,exist_ok=True)
    page.screenshot(path=path/f'{w}x{h}-{name.lower().replace(" ","-")}-FAILED.png',full_page=False,animations='disabled')
   raise AssertionError(f'{w}x{h} {name}: {page.evaluate(FITS)}') from error
  if CAPTURE and capture:
   path=Path(CAPTURE);path.mkdir(parents=True,exist_ok=True)
   page.screenshot(path=path/f'{w}x{h}-{name}.png',full_page=False,animations='disabled')
 fits('directory')
 pages=directory.get_by_role('navigation',name='Players pages')
 origin=directory.locator('[data-world-player]').first
 first_id=origin.get_attribute('data-world-player')
 pages.get_by_role('button',name='Next players').focus();page.evaluate('window.padInput(0)')
 expect(pages).to_contain_text('Page 2 of')
 assert directory.locator('[data-world-player]').first.get_attribute('data-world-player')!=first_id
 fits('directory-next')
 selected=directory.locator('[data-world-player]').first
 selected_id=selected.get_attribute('data-world-player')
 selected.click();dialog=page.get_by_role('dialog',name='Player profile')
 expect(dialog).to_be_visible()
 button('Back to previous screen').click()
 expect(directory.locator(f'[data-world-player="{selected_id}"]')).to_be_focused()
 expect(pages).to_contain_text('Page 2 of')
 search=directory.get_by_role('searchbox',name='Search player')
 search.fill('Dante Vale')
 expect(pages).to_contain_text('Page 1 of')
 button('Dante Vale').click();fits('own-profile-overview')
 profile_tabs=dialog.get_by_role('navigation',name='Player profile sections')
 def select(name):
  target=profile_tabs.get_by_role('button',name=name,exact=True)
  target.focus();page.evaluate('window.padInput(0)')
  expect(target).to_have_attribute('aria-pressed','true')
 def all_values(section,label,classification):
  select(section);fits('own-'+section.lower().replace(' ','-') if classification=='exact' else 'unknown-'+section.lower().replace(' ','-'))
  row_selector='.world-measurement-grid>div' if section=='Physical profile' else '.world-skill-grid>div'
  pagination=dialog.get_by_role('navigation',name=label+' pages')
  total=int(re.findall(r'of (\d+)',pagination.inner_text())[-1]);seen=[]
  while True:
   records=dialog.locator(row_selector)
   names=records.locator('dt').all_inner_texts()
   values=records.locator('dd').all_inner_texts()
   if classification=='exact' and section!='Physical profile':assert all(v.isdecimal() for v in values),values
   if classification=='unknown':assert all(v=='Unknown' for v in values),values
   seen.extend(names);fits(section,capture=False)
   nxt=pagination.get_by_role('button',name='Next '+label.lower())
   if nxt.is_disabled():break
   nxt.focus();page.evaluate('window.padInput(0)')
  assert len(seen)==len(set(seen))==total,(section,seen,total)
  return total
 for section in ('Core skills','Shooting','Movement and technique'):
  total=all_values(section,'Attributes','exact')
  if section=='Shooting':assert total==18,total
 all_values('Physical profile','Measurements','exact')
 select('Match record');fits('own-record')
 button('Back to previous screen').click();expect(button('Dante Vale')).to_be_focused()
 search.fill('')
 directory.get_by_label('Country').select_option('United States')
 directory.locator('[data-world-player]').first.click();expect(dialog).to_be_visible()
 all_values('Shooting','Attributes','unknown')
 all_values('Movement and technique','Attributes','unknown')
 select('Scouting reports');fits('scout-actions')
 expect(dialog.get_by_role('button',name='Request scouting report')).to_be_disabled()
 button('Back to previous screen').click()
 nav.get_by_role('button',name='Free Agents',exact=True).click()
 expect(page.locator('.free-agent-screen[data-recruitment-paged=true]')).to_be_visible()
 fits('free-agents')
 free_pages=page.get_by_role('navigation',name='Free agents pages')
 free_ids=page.locator('.free-agent-screen [data-world-player]')
 if free_pages.get_by_role('button',name='Next free agents').is_enabled():
  first_free=free_ids.first.get_attribute('data-world-player')
  free_pages.get_by_role('button',name='Next free agents').focus();page.evaluate('window.padInput(0)')
  expect(free_pages).to_contain_text('Page 2 of')
  assert free_ids.first.get_attribute('data-world-player')!=first_free
 button('More filters').click();fits('free-agent-filters')
 page.get_by_label('Minimum age').select_option('24');page.get_by_label('Maximum age').select_option('28')
 page.get_by_label('Position').select_option('PG');page.get_by_label('Scouted playing style').select_option('unknown')
 button('Show filtered players').click();expect(free_pages).to_contain_text('Page 1 of')
 for text in page.locator('.free-agent-info').all_inner_texts():
  assert 'PG' in text and 'Unknown playing style' in text
  assert 24<=int(text.split('Age ')[1].split(' ')[0])<=28
 fits('filtered-free-agents')
 assert not errors,errors
 print(f'{w}x{h}: bounded directory, profile focus/page return, complete own and hidden external attribute pages, free agent filters passed.',flush=True);page.close()

with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 exercise(browser,1280,720,'Compact')
 exercise(browser,1920,1080,'TV')
 browser.close()
