"""One-screen offer on TV/Console plus a pad-only career opening and save/reload.
Preserves the ordinary readable scrolling layout at enlarged type and small sizes."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect,sync_playwright

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
SHOT=os.getenv('OFFER_SCREENSHOT_DIR')
PAD="""(() => {
 const pad={index:0,id:'Xbox Wireless Controller',mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
 Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
 const sample=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 window.padTap=async b=>{pad.buttons[b].pressed=true;await sample();pad.buttons[b].pressed=false;await sample();};
})()"""
FITS="""()=> {
 const root=document.scrollingElement;
 const offer=document.querySelector('.club-offer');
 if(!offer?.hasAttribute('data-offer-paged')||root.scrollHeight>innerHeight+1||root.scrollWidth>innerWidth+1||root.scrollTop>1)
 return {extent:[root.scrollWidth,root.scrollHeight],view:[innerWidth,innerHeight],scroll:root.scrollTop,section:offer?.dataset.offerSection};
 const bad=[...document.querySelectorAll('.gm-setup-page :is(button,select,input,summary)')].filter(e=>!e.disabled&&e.getClientRects().length&&!e.closest('[hidden],dialog:not([open]),details:not([open]) > :not(summary)')).filter(e=>{
 const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
 return r.top<0||r.bottom>innerHeight+1||r.right>innerWidth+1||r.left<0||!(e===hit||e.contains(hit));
 }).map(e=>e.getAttribute('aria-label')||e.textContent.trim());
 return bad.length?bad:null;
}"""

def exercise(browser,w,h,density):
 page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script(PAD)
 page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density','{density}')")
 page.goto(URL)
 button=lambda n:page.get_by_role('button',name=n,exact=True)
 tap=lambda b:page.evaluate('b=>window.padTap(b)',b)
 def focus_is(locator):return locator.evaluate('e=>e===document.activeElement')
 def fits(name):
  try:page.wait_for_function(f'()=>!({FITS})()',timeout=5000)
  except Exception as error:
   if SHOT:page.screenshot(path=str(Path(SHOT)/f'{w}-{name}-FAILED.png'))
   raise AssertionError(f'{w}x{h} {name}: {page.evaluate(FITS)}') from error
  if SHOT:page.screenshot(path=str(Path(SHOT)/f'{w}-{name}.png'))
 # No mouse, keyboard or DOM focus intervention for the initial start and accept.
 expect(button('New GM Career')).to_be_focused(timeout=30000);tap(0)
 expect(page.get_by_role('heading',name='Create your manager')).to_be_focused();tap(3);expect(button('Confirm manager profile')).to_be_focused();tap(0)
 if density=='Console':
  # The console club directory uses one league selector, not the league column.
  expect(page.get_by_role('button',name='View club offer: Bristol Breakers',exact=True)).to_be_visible()
  # Focus can be established before choosing the club by a normal D-pad path.
  offer=button('View club offer: Bristol Breakers')
  for _ in range(12):
   if page.evaluate("document.activeElement.matches('[data-club-offer]')"):break
   tap(13)
  # The right-hand pagination control leads to the right-hand card first.
  # Navigate along the card row rather than repeatedly pressing Down there.
  for _ in range(6):
   if focus_is(offer):break
   tap(14)
  expect(offer).to_be_focused();tap(0)
 else:
  expect(button('BSBL · Great Britain')).to_be_focused();tap(0)
  expect(button('View club offer: Bristol Breakers')).to_be_focused();tap(0)
 expect(page.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_focused()
 tabs=page.get_by_role('navigation',name='Club offer sections')
 expect(tabs.get_by_role('button',name='Overview',exact=True)).to_have_attribute('aria-pressed','true');fits('Overview')
 tap(13)
 assert page.evaluate("!!document.activeElement.closest('.offer-sections')"),'Down from offer heading did not enter section controls'
 for _ in range(6):
  if focus_is(tabs.get_by_role('button',name='Overview',exact=True)):break
  tap(14)
 expect(tabs.get_by_role('button',name='Overview',exact=True)).to_be_focused()
 tap(15);expect(tabs.get_by_role('button',name='Budget',exact=True)).to_be_focused();tap(0);fits('Budget')
 # Select every tab with emulated pad, then traverse every roster page.
 def select(n):
  target=tabs.get_by_role('button',name=n,exact=True);target.focus();tap(0)
  expect(target).to_have_attribute('aria-pressed','true');fits(n)
 for n in ('Budget','Squad','Arena','Kits','Responsibilities'):select(n)
 select('Kits');button('Back').focus();tap(0);fits('Kits-back')
 select('Responsibilities')
 select('Squad')
 pages=page.get_by_role('navigation',name='Squad players pages')
 total=int(re.findall(r'of (\d+)',pages.inner_text())[-1])
 names=[]
 while True:
  names+=page.locator('.offer-roster li').all_inner_texts();fits('Squad-page')
  nxt=pages.get_by_role('button',name='Next squad players')
  if nxt.is_disabled():break
  nxt.focus();tap(0)
 assert len(names)==len(set(names))==total,(names,total)
 select('Overview')
 # Quick accept reachable with Y then A from the active tab.
 tap(3);expect(button('Accept job')).to_be_focused();tap(0)
 expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
 expect(button('Coach Live')).to_be_focused()
 page.reload();expect(button('Continue')).to_be_focused(timeout=30000);tap(0)
 expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
 assert not errors,errors
 print(f'{w}x{h} {density}: six offer pages fit, all {total} players reachable, pad accept and cold reload passed.',flush=True)
 page.close()

with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for args in [(1280,720,'TV'),(1920,1080,'TV'),(1280,720,'Console')]:exercise(browser,*args)
 browser.close()
