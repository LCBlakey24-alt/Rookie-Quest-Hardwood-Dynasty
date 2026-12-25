"""Opt-in local two-context browser race, actual adapter and engine."""
import os,time
from playwright.sync_api import expect,sync_playwright
expect.set_options(timeout=20000)
URL=os.getenv('HC_PRIVATE_BROWSER_URL','http://127.0.0.1:4197')
FIRST='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';SECOND='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
FITS="""() => {
 const root=document.scrollingElement;
 if(root.scrollHeight>innerHeight+1||root.scrollWidth>innerWidth+1||root.scrollTop>1)
  return {viewport:[innerWidth,innerHeight],actual:[root.scrollWidth,root.scrollHeight],scroll:root.scrollTop};
 return [...document.querySelectorAll('.private-league-panel :is(button,input,select):not(:disabled)')].flatMap(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||r.height<43||!(hit===e||e.contains(hit))?[{name:e.textContent.trim()||e.value,rect:[r.x,r.y,r.width,r.height]}]:[]});
}"""
def run(browser,w,h):
 contexts=[browser.new_context(viewport={'width':w,'height':h},reduced_motion='reduce') for _ in range(2)]
 a,b=[c.new_page() for c in contexts];errors=[]
 for p in (a,b):p.set_default_timeout(20000);p.on('pageerror',lambda e:errors.append(str(e)))
 a.request.post(URL+'/__qa/reset')
 def btn(p,n):return p.get_by_role('button',name=n,exact=True)
 def click(p,n):btn(p,n).click()
 def fits(p,where):
  result=p.evaluate(FITS);assert result==[],(w,h,where,result)
 def state():return a.request.get(URL+'/__qa/state').json()
 def open_campaign(p,id):
  click(p,'Find my leagues');p.get_by_label('My campaigns').select_option(id);fits(p,'discovery');click(p,'Open league')
  expect(p.get_by_role('region',name='Shared league lobby')).to_be_visible()
 def refresh(p):click(p,'Refresh');expect(btn(p,'Refresh')).to_be_enabled()
 def tabs(p,*names):
  for n in names:click(p,n);fits(p,n)
 for p,seat in ((a,'host'),(b,'friend')):
  p.goto(URL+'/test/private-beta/browser/harness.html?seat='+seat,wait_until='domcontentloaded');expect(btn(p,'Find my leagues')).to_be_visible();fits(p,'entry')
 open_campaign(a,FIRST);tabs(a,'Club','Settings','Invites','Schedule','Results','Lobby')
 click(a,'Invites');click(a,'Create one-hour invite');code=a.get_by_label('One-time code, share privately').input_value();assert len(code)==43;fits(a,'invite')
 a.get_by_label('One-time code, share privately').focus();a.keyboard.press('Tab');expect(btn(a,'Clear code')).to_be_focused()
 b.get_by_label('League ID').fill(FIRST);b.get_by_label('Invitation code').fill(code);click(b,'Join invited league');expect(b.get_by_role('region',name='Shared league lobby')).to_be_visible();fits(b,'guest joined')
 click(a,'Clear code');click(a,'List invitations');expect(a.get_by_role('list',name='Invitation status')).to_contain_text('redeemed');click(a,'Lobby');refresh(a)
 clubs=a.get_by_label('Available club').locator('option').evaluate_all('xs=>xs.map(x=>x.value).filter(Boolean)')
 a.get_by_label('Available club').select_option(clubs[0]);click(a,'Claim club');expect(btn(a,'Release club')).to_be_visible();fits(a,'claim')
 refresh(b);assert clubs[0] not in b.get_by_label('Available club').locator('option').evaluate_all('xs=>xs.map(x=>x.value)')
 b.get_by_label('Available club').select_option(clubs[1]);click(b,'Claim club');expect(btn(b,'Release club')).to_be_visible()
 refresh(a);click(a,'Settings');a.get_by_label('CPU difficulty').select_option('veteran');expect(btn(a,'Enable timed days')).to_be_enabled()
 a.get_by_label('Timed days (5–60 minutes)').fill('10');click(a,'Enable timed days');expect(a.get_by_text('10 minutes per day')).to_be_visible();fits(a,'timed settings')
 click(a,'Lobby');click(a,'Ready for league start');expect(btn(a,'Cancel lobby ready')).to_be_visible()
 refresh(b);click(b,'Ready for league start');expect(btn(b,'Cancel lobby ready')).to_be_visible()
 refresh(a);click(a,'Start shared league');expect(btn(a,'Ready for next day')).to_be_visible();fits(a,'started')
 refresh(b);expect(btn(b,'Ready for next day')).to_be_visible()
 click(a,'Club');a.get_by_label('Pace',exact=True).select_option('Slow');click(a,'Save private plan');expect(btn(a,'Save private plan')).to_be_enabled();fits(a,'private tactics')
 refresh(b);click(b,'Club');assert b.get_by_label('Pace',exact=True).input_value()!='Slow';fits(b,'guest private tactics')
 click(a,'Lobby');old=state();click(a,'Ready for next day');expect(btn(a,'Retry same decision')).to_be_visible();fits(a,'retry')
 assert state()['revision']==old['revision']+1
 click(a,'Retry same decision');expect(btn(a,'Cancel day ready')).to_be_visible();assert state()['revision']==old['revision']+1 and state()['receipts']==old['receipts']+1
 refresh(b);click(b,'Lobby');click(b,'Ready for next day');expect(btn(b,'Ready for next day')).to_be_visible()
 assert state()['day']==old['day']+1
 refresh(a);tabs(a,'Schedule','Results');tabs(b,'Schedule','Results')
 click(a,'Schedule');next_page=btn(a,'Next');next_page.focus();a.keyboard.press('Enter');fits(a,'keyboard page')
 b.reload(wait_until='domcontentloaded');open_campaign(b,FIRST);fits(b,'guest reconnect');expect(b.locator('header>span')).to_contain_text('Revision '+str(state()['revision']))
 a.request.post(URL+'/__qa/hold');deadline=time.monotonic()+9
 while not state()['held'] and time.monotonic()<deadline:time.sleep(.15)
 assert state()['held'],'poll did not reach test harness'
 click(a,'Campaigns');open_campaign(a,SECOND);a.request.post(URL+'/__qa/release');a.wait_for_timeout(350)
 expect(a.locator('header>span')).to_contain_text('lobby · Revision 0');fits(a,'stale poll ignored');assert not errors,errors
 for c in contexts:c.close()
 print(f'{w}x{h}: real two-context invite, ready, retry, tactics privacy, reconnect, stale polling and bounded layouts passed',flush=True)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
 for w,h in ((1280,720),(1920,1080),(844,390)):run(browser,w,h)
 browser.close()
