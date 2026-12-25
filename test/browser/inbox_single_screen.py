"""Paged Inbox: no hidden controls, complete traversal, real filter and action paths."""
import os,re
from playwright.sync_api import expect,sync_playwright
from gm_controller_reach import PAD

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
FITS="""() => {
 const root=document.scrollingElement;
 if (!document.querySelector('[data-paged-inbox=true]') || root.scrollHeight>innerHeight+1 || root.scrollWidth>innerWidth+1 || root.scrollTop>1)
   return {actual:[root.scrollWidth,root.scrollHeight],viewport:[innerWidth,innerHeight],scroll:root.scrollTop};
 const els=[...document.querySelectorAll('.gm-inbox :is(button,input,select),.gm-continue-dock button,.sidebar .gm-nav-group-toggle')].filter(e=>!e.disabled&&e.getClientRects().length);
 const failures=els.flatMap(e=>{
   const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   return r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1||!(e===hit||e.contains(hit))?[e.getAttribute('aria-label')||e.textContent.trim()]:[];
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
 def route(name):
  group=nav.get_by_role('button',name='Front office',exact=True)
  if group.get_attribute('aria-expanded')=='false':group.click()
  nav.get_by_role('button',name=name,exact=True).click()
 for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):button(name).click()
 route('Inbox')
 inbox=page.locator('.gm-inbox')
 messages=inbox.locator('.gm-inbox-item')
 filters=inbox.get_by_role('group',name='Show messages')
 sections=inbox.get_by_role('navigation',name='Inbox sections')
 pages=inbox.get_by_role('navigation',name='Inbox message pages')
 def fits():
  page.evaluate('window.scrollTo(0,0)')
  try:page.wait_for_function(f'()=>!({FITS})()',timeout=7000)
  except Exception as error:raise AssertionError(f'{w}x{h}: {page.evaluate(FITS)}') from error
 def filter_by(name):filters.get_by_role('button',name=re.compile('^'+name+r' \d+$')).click()
 def traverse():
  seen=[];total=int(re.findall(r'of (\d+)',pages.inner_text())[-1])
  while True:
   fits()
   seen+=messages.locator('.gm-inbox-title strong').all_inner_texts()
   next_button=pages.get_by_role('button',name='Next messages')
   if next_button.is_disabled():break
   next_button.focus();page.evaluate('window.padInput(0)')
  assert len(seen)==len(set(seen))==total,(seen,total)
  return total
 fits()
 initial_total=traverse()
 assert initial_total>1
 filter_by('All')
 first=messages.first
 first.get_by_role('button',name='Pin',exact=True).click()
 filter_by('Pinned');expect(messages).to_have_count(1)
 expect(messages.first.get_by_role('button',name='Unpin',exact=True)).to_be_visible();fits()
 messages.first.get_by_role('button',name='Mark read',exact=True).click()
 expect(messages.first.get_by_role('button',name='Mark unread',exact=True)).to_be_visible()
 messages.first.get_by_role('button',name='Hide',exact=True).click()
 expect(messages).to_have_count(0)
 filter_by('Hidden');expect(messages).to_have_count(1);fits()
 messages.first.get_by_role('button',name='Restore',exact=True).click()
 expect(messages).to_have_count(0)
 filter_by('All')
 inbox.get_by_role('searchbox',name='Search inbox messages').fill('nonexistent test')
 expect(messages).to_have_count(0);fits()
 inbox.get_by_role('searchbox',name='Search inbox messages').fill('')
 inbox.get_by_role('combobox',name='Message type').select_option('Fixture')
 expect(messages).to_have_count(1);expect(messages.first).to_contain_text('Fixture');fits()
 inbox.get_by_role('combobox',name='Message type').select_option('Any')
 button('Mark filtered as read').click()
 filter_by('Unread');expect(messages).to_have_count(0);fits()
 filter_by('All');button('Mark filtered as unread').click()
 filter_by('Unread');assert traverse()==initial_total
 sections.get_by_role('button',name='Transfers').focus();page.evaluate('window.padInput(0)')
 decisions=inbox.get_by_label('Transfer decisions')
 expect(decisions).to_be_visible();fits()
 row=decisions.get_by_role('button').filter(has_text='Compare offers').first
 if row.count():row.click();expect(page.locator('.market-bid').first).to_be_visible()
 else:expect(decisions).to_contain_text('No outstanding transfer decisions.')
 route('Dashboard');button('Quick Sim My Next Game').click()
 route('Inbox');expect(inbox).to_be_visible()
 assert traverse()>initial_total
 page.set_viewport_size({'width':390,'height':844})
 expect(inbox).not_to_have_attribute('data-paged','true')
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
 expect(inbox.get_by_role('searchbox',name='Search inbox messages')).to_be_visible()
 assert not errors,errors
 page.close()
 print(f'{w}x{h}: all Inbox pages, pin/read/hide/restore, search/type and bulk filters, transfer access, after-match pages and portrait reflow passed.',flush=True)

with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 exercise(browser,1280,720,'Compact')
 exercise(browser,1920,1080,'TV')
 browser.close()
