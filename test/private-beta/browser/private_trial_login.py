"""Synthetic account sign-in, isolated trial UI + actual shared league adapter."""
import os
from playwright.sync_api import expect,sync_playwright
expect.set_options(timeout=20000)
URL=os.getenv('HC_PRIVATE_BROWSER_URL','http://127.0.0.1:4197')
FIRST='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
FITS="""() => {
 const root=document.scrollingElement;
 if(root.scrollHeight>innerHeight+1||root.scrollWidth>innerWidth+1||root.scrollTop>1)return {viewport:[innerWidth,innerHeight],actual:[root.scrollWidth,root.scrollHeight]};
 return [...document.querySelectorAll('main :is(button,input,select):not(:disabled)')].flatMap(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||r.height<43||!(hit===e||e.contains(hit))?[e.textContent.trim()||e.getAttribute('type')]:[]});
}"""
def run(browser,w,h):
 contexts=[browser.new_context(viewport={'width':w,'height':h},reduced_motion='reduce') for _ in range(2)]
 a,b=[c.new_page() for c in contexts]
 a.request.post(URL+'/__qa/reset')
 errors=[]
 def btn(p,n):return p.get_by_role('button',name=n,exact=True)
 def click(p,n):btn(p,n).click()
 def fits(p,n):assert p.evaluate(FITS)==[],(w,h,n,p.evaluate(FITS))
 def login(p,email,ok=True):
  p.get_by_label('Email',exact=True).fill(email);p.get_by_label('Password',exact=True).fill('synthetic-test-only');click(p,'Sign in')
  if ok:expect(btn(p,'Find my leagues')).to_be_visible()
  else:expect(p.get_by_role('status')).to_contain_text('Sign-in unavailable')
 def open_world(p):
  click(p,'Find my leagues');p.get_by_label('My campaigns').select_option(FIRST);click(p,'Open league')
  expect(p.get_by_role('region',name='Shared league lobby')).to_be_visible()
 for p in (a,b):
  p.on('pageerror',lambda e:errors.append(str(e)));p.goto(URL+'/test/private-beta/browser/trial-harness.html')
  expect(btn(p,'Sign in')).to_be_visible();fits(p,'login')
  assert p.get_by_role('button',name='Sign up').count()==0
 login(a,'outsider@example.invalid',False);assert btn(a,'Find my leagues').count()==0;fits(a,'denied')
 login(a,'host@example.invalid');open_world(a);fits(a,'host lobby')
 click(a,'Settings');expect(a.get_by_text('Untimed private trial. Every manager must be ready before the date advances.')).to_be_visible()
 assert btn(a,'Enable timed days').count()==0;fits(a,'untimed settings')
 revision=int(a.locator('header>span').inner_text().split('Revision ')[1])
 # A tampered external client cannot enable timing even with a valid test bearer.
 resp=a.request.post(URL+'/api/private-league/worlds/'+FIRST+'/action',headers={'Authorization':'Bearer local-test-host'},data={'actionId':'tamper-timer','expectedRevision':revision,'command':{'kind':'timed-days','enabled':True,'minutes':10}})
 assert resp.status==409
 assert btn(a,'Enable live head-to-head (private test)').count()==0
 resp=a.request.post(URL+'/api/private-league/worlds/'+FIRST+'/action',headers={'Authorization':'Bearer local-test-host'},data={'actionId':'tamper-live','expectedRevision':revision,'command':{'kind':'fixture-live','enabled':True}})
 assert resp.status==409
 click(a,'Invites');click(a,'Create one-hour invite');code=a.get_by_label('One-time code, share privately').input_value();fits(a,'invite')
 login(b,'friend@example.invalid');b.get_by_label('League ID').fill(FIRST);b.get_by_label('Invitation code').fill(code);click(b,'Join invited league')
 expect(b.get_by_role('region',name='Shared league lobby')).to_be_visible();fits(b,'invited guest')
 click(a,'Clear code');click(a,'Lobby');click(a,'Refresh');expect(btn(a,'Refresh')).to_be_enabled()
 clubs=a.get_by_label('Available club').locator('option').evaluate_all('xs=>xs.map(x=>x.value).filter(Boolean)')
 a.get_by_label('Available club').select_option(clubs[0]);click(a,'Claim club');expect(btn(a,'Release club')).to_be_visible()
 click(b,'Refresh');expect(btn(b,'Refresh')).to_be_enabled();b.get_by_label('Available club').select_option(clubs[1]);click(b,'Claim club');expect(btn(b,'Release club')).to_be_visible()
 click(a,'Refresh');expect(btn(a,'Refresh')).to_be_enabled();click(a,'Ready for league start');expect(btn(a,'Cancel lobby ready')).to_be_visible()
 click(b,'Refresh');expect(btn(b,'Refresh')).to_be_enabled();click(b,'Ready for league start');expect(btn(b,'Cancel lobby ready')).to_be_visible()
 click(a,'Refresh');expect(btn(a,'Start shared league')).to_be_enabled();click(a,'Start shared league');expect(btn(a,'Ready for next day')).to_be_visible();fits(a,'untimed started')
 assert a.get_by_text('Time remaining:',exact=False).count()==0
 click(a,'Club');click(a,'Edit rotation');fits(a,'rotation first page')
 # Both owners see only their own rotation. Adjust two entries by a balanced minute.
 mins=a.get_by_role('spinbutton')
 first,second=mins.nth(0),mins.nth(1)
 x,y=int(first.input_value()),int(second.input_value())
 assert x>1
 first.fill(str(x-1));second.fill(str(y+1))
 expect(btn(a,'Save rotation')).to_be_enabled()
 click(a,'Save rotation');expect(a.get_by_role('status')).to_contain_text('Decision saved')
 fits(a,'rotation saved')
 while a.get_by_role('combobox',name='Promote ',exact=False).count()==0:
  click(a,'Next rotation')
 fits(a,'rotation bench page')
 swap=a.get_by_role('combobox',name='Promote ',exact=False).first
 choice=swap.locator('option').evaluate_all('xs=>xs.map(x=>x.value).filter(Boolean)')[0]
 swap.select_option(choice);click(a,'Save rotation');expect(a.get_by_role('status')).to_contain_text('Decision saved');fits(a,'rotation promoted')
 view=a.request.get(URL+'/api/private-league/worlds/'+FIRST,headers={'Authorization':'Bearer local-test-host'}).json()
 other=b.request.get(URL+'/api/private-league/worlds/'+FIRST,headers={'Authorization':'Bearer local-test-friend'}).json()
 assert view['own']['rotation'][0]['playerId'] not in [r['playerId'] for r in other['own']['rotation']]
 assert 'managerContact' not in view and 'managerContact' not in other
 resp=a.request.post(URL+'/api/private-league/worlds/'+FIRST+'/action',headers={'Authorization':'Bearer local-test-host'},data={'actionId':'tamper-chat','expectedRevision':view['revision'],'command':{'kind':'send-message','toClubId':other['own']['clubId'],'channel':'phone','text':'synthetic denied'}})
 assert resp.status==409
 click(a,'Lobby')
 old=a.request.get(URL+'/__qa/state').json()
 click(a,'Ready for next day');expect(btn(a,'Retry same decision')).to_be_visible();click(a,'Retry same decision');expect(btn(a,'Cancel day ready')).to_be_visible()
 assert a.request.get(URL+'/__qa/state').json()['day']==old['day']
 click(a,'Club');expect(btn(a,'Save rotation')).to_be_disabled();fits(a,'rotation locked');click(a,'Lobby')
 click(b,'Refresh');expect(btn(b,'Ready for next day')).to_be_enabled();click(b,'Ready for next day');expect(btn(b,'Ready for next day')).to_be_enabled()
 assert a.request.get(URL+'/__qa/state').json()['day']==old['day']+1
 click(b,'Sign out');expect(btn(b,'Sign in')).to_be_visible();login(b,'friend@example.invalid');open_world(b);fits(b,'signed in again')
 assert b.evaluate('Object.keys(localStorage).every(k=>!k.includes("auth"))') and 'local-test-' not in b.url
 assert not errors,errors
 for c in contexts:c.close()
 print(f'{w}x{h}: existing-account synthetic Auth gate, tampered timer/chat denial, private rotation, untimed Ready/signout/rejoin and strict viewport passed',flush=True)
def readonly(browser):
 c=browser.new_context(viewport={'width':1280,'height':720},reduced_motion='reduce')
 p=c.new_page(); assert p.request.post(URL+'/__qa/reset').ok
 posts=[];p.on('request',lambda r:posts.append(r.url) if r.method=='POST' and '/api/private-league/' in r.url else None)
 p.goto(URL+'/test/private-beta/browser/trial-harness.html?mode=readonly')
 def btn(n):return p.get_by_role('button',name=n,exact=True)
 p.get_by_label('Email',exact=True).fill('host@example.invalid')
 p.get_by_label('Password',exact=True).fill('synthetic-test-only');btn('Sign in').click()
 expect(btn('Find my leagues')).to_be_visible()
 expect(p.get_by_text('READ ONLY',exact=False)).to_be_visible()
 expect(btn('Join invited league')).to_be_disabled()
 btn('Find my leagues').click();p.get_by_label('My campaigns').select_option(FIRST);btn('Open league').click()
 expect(p.get_by_role('region',name='Shared league lobby')).to_be_visible()
 clubs=p.get_by_label('Available club').locator('option').evaluate_all('xs=>xs.map(x=>x.value).filter(Boolean)')
 p.get_by_label('Available club').select_option(clubs[0]);expect(btn('Claim club')).to_be_disabled()
 expect(btn('Ready for league start')).to_be_disabled()
 expect(btn('Start shared league')).to_be_disabled()
 btn('Settings').click();assert btn('Enable live head-to-head (private test)').count()==0
 expect(p.get_by_label('CPU difficulty')).to_be_disabled()
 btn('Invites').click();expect(btn('Create one-hour invite')).to_be_disabled()
 assert posts==[],posts
 assert p.request.get(URL+'/__qa/state').json()['revision']==0
 c.close()
 print('Read-only browser: authenticated discovery/read succeeds, all mutation controls blocked, no API POST or revision change.',flush=True)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
 for w,h in ((1280,720),(1920,1080),(844,390)):run(browser,w,h)
 readonly(browser)
 browser.close()
