"""Private loopback QA: independent browser sessions see authoritative game minute and pause barriers."""
import os
from playwright.sync_api import sync_playwright,expect
URL=os.getenv('HC_PRIVATE_BROWSER_URL','http://127.0.0.1:4197')
FIRST='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
 a,g=[b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce') for _ in range(2)]
 errors=[]
 # Previous browser suites may have started a campaign in this same loopback
 # harness. Reset synthetic fixtures explicitly, never a hosted endpoint.
 assert a.request.post(URL+'/__qa/reset').ok
 for p,seat in [(a,'host'),(g,'friend')]:
  p.set_default_timeout(20000);p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(URL+'/test/private-beta/browser/harness.html?seat='+seat,wait_until='domcontentloaded')
 def btn(p,name):return p.get_by_role('button',name=name,exact=True)
 def click(p,name):btn(p,name).click()
 def refresh(p):click(p,'Refresh');expect(btn(p,'Refresh')).to_be_enabled()
 def open_host(p):
  click(p,'Find my leagues');p.get_by_label('My campaigns').select_option(FIRST);click(p,'Open league')
  expect(p.get_by_role('region',name='Shared league lobby')).to_be_visible()
 open_host(a);click(a,'Invites');click(a,'Create one-hour invite');code=a.get_by_label('One-time code, share privately').input_value()
 g.get_by_label('League ID').fill(FIRST);g.get_by_label('Invitation code').fill(code);click(g,'Join invited league')
 expect(g.get_by_role('region',name='Shared league lobby')).to_be_visible()
 fixture=(a.request.get(URL+'/worlds/'+FIRST,headers={'Authorization':'Bearer local-test-host'}).json())['schedule'][0]
 click(a,'Lobby');refresh(a);a.get_by_label('Available club').select_option(fixture['homeTeamId']);click(a,'Claim club')
 expect(btn(a,'Release club')).to_be_visible()
 refresh(g);g.get_by_label('Available club').select_option(fixture['awayTeamId']);click(g,'Claim club')
 expect(btn(g,'Release club')).to_be_visible()
 refresh(a);click(a,'Settings');click(a,'Enable live head-to-head (private test)');expect(btn(a,'Disable live head-to-head')).to_be_visible()
 click(a,'Lobby');click(a,'Ready for league start');expect(btn(a,'Cancel lobby ready')).to_be_visible()
 refresh(g);click(g,'Ready for league start');expect(btn(g,'Cancel lobby ready')).to_be_visible()
 refresh(a);click(a,'Start shared league');expect(btn(a,'Ready for next day')).to_be_disabled()
 refresh(g);expect(btn(g,'Ready for next day')).to_be_disabled()
 click(a,'Live match');click(g,'Live match')
 click(a,'Ready for tip-off');expect(btn(a,'Waiting for opponent')).to_be_disabled()
 refresh(g);click(g,'Ready for tip-off');expect(btn(g,'Pause fixture (3 left)')).to_be_visible()
 expect(g.get_by_text('1 game minutes elapsed',exact=False)).to_be_visible()
 refresh(a);expect(a.get_by_text('1 game minutes elapsed',exact=False)).to_be_visible()
 click(a,'Pause fixture (3 left)');expect(btn(a,'Ready to resume')).to_be_visible()
 refresh(g);expect(btn(g,'Ready to resume')).to_be_visible()
 g.wait_for_timeout(5000);expect(g.get_by_text('1 game minutes elapsed',exact=False)).to_be_visible()
 g.set_viewport_size({'width':844,'height':390});
 click(g,'Tactics');g.get_by_label('Pace',exact=True).select_option('Slow');click(g,'Save fixture tactics');expect(btn(g,'Save fixture tactics')).to_be_enabled()
 assert g.evaluate('document.scrollingElement.scrollWidth<=innerWidth+1');
 click(g,'Ready to resume');expect(btn(g,'Waiting for opponent to resume')).to_be_disabled()
 refresh(a);click(a,'Ready to resume');expect(btn(a,'Pause fixture (2 left)')).to_be_visible()
 expect(a.get_by_text('2 game minutes elapsed',exact=False)).to_be_visible()
 refresh(g);expect(g.get_by_text('2 game minutes elapsed',exact=False)).to_be_visible()
 assert not errors,errors
 print('Two browser accounts: live fixture readiness, automatic synchronized minute, scoped pause, private tactics, dual resume passed.',flush=True)
 b.close()
