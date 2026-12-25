"""Gamepad Back/Menu must respect dialog cancel rules and restore page focus.
Uses browser pad emulation and synthetic reports, not physical Xbox certification."""
import os
import base64
from playwright.sync_api import expect, sync_playwright

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
PAD="""(() => {
 const pad={index:0,id:'Xbox Wireless Controller',mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
 Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
 const sample=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))));
 window.padTap=async b=>{pad.buttons[b].pressed=true;await sample();pad.buttons[b].pressed=false;await sample();};
 window.samplePad=sample;
 const revoke=URL.revokeObjectURL.bind(URL);window.revokedEvidence=0;
 URL.revokeObjectURL=url=>{window.revokedEvidence++;return revoke(url);};
})()"""
PNG=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aY4sAAAAASUVORK5CYII=')

def exercise(browser,w,h,density):
 page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 sent=[];pending=[]
 page.add_init_script(PAD)
 if w==1920:page.add_init_script("Object.defineProperty(HTMLDialogElement.prototype, 'requestClose', {value:undefined,configurable:true})")
 page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density','{density}')")
 def receive(route):
  if route.request.method=='GET':route.fulfill(status=200,json={'available':True})
  else:
   sent.append(route.request.post_data_json);pending.append(route)
 page.route('**/api/report-issue',receive)
 page.goto(URL)
 button=lambda n:page.get_by_role('button',name=n,exact=True)
 tap=lambda b:page.evaluate('b=>window.padTap(b)',b)
 def choose(control):
  control.focus();tap(0)
 def route(group,name):
  nav=page.get_by_role('navigation',name='Main navigation')
  group_button=nav.get_by_role('button',name=group,exact=True)
  if group_button.get_attribute('aria-expanded')=='false':group_button.click()
  nav.get_by_role('button',name=name,exact=True).click()
 # Enter the real front office, then repeat the same profile via the pad.
 for n in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'):button(n).click()
 page.evaluate('window.samplePad()')
 route('Recruitment','Transfer market');button('All Players').click()
 directory=page.get_by_role('region',name='World player directory')
 origin=directory.locator('[data-world-player]').first
 dialog=page.locator('dialog.world-player-profile')
 for cancel in (1,9):
  choose(origin);expect(dialog).to_be_visible()
  tap(cancel);expect(dialog).to_have_count(0,timeout=3000)
  expect(origin).to_be_focused()
 route('Club','Staff')
 page.get_by_role('navigation',name='Staff pages').get_by_role('button',name='All Staff',exact=True).click()
 origin=page.locator('[data-staff-profile]').first
 dialog=page.locator('dialog.staff-directory-profile')
 for cancel in (1,9):
  choose(origin);expect(dialog).to_be_visible()
  tap(cancel);expect(dialog).to_have_count(0,timeout=3000)
  expect(origin).to_be_focused()
 # Cancelling a report must actively discard unsent evidence, not just hide it.
 trigger=button('Report an issue');choose(trigger)
 report=page.get_by_role('dialog',name='Report an issue')
 expect(report).to_be_visible()
 report.locator('input[type=file]').set_input_files({'name':'qa.png','mimeType':'image/png','buffer':PNG})
 expect(report.get_by_role('checkbox')).not_to_be_checked()
 before=page.evaluate('window.revokedEvidence')
 tap(1);expect(report).not_to_be_visible()
 assert page.evaluate('window.revokedEvidence')>before,'B left unsent evidence allocated'
 assert not sent
 choose(trigger);expect(report).to_be_visible()
 expect(report.locator('img')).to_have_count(0)
 # A request cannot be dismissed by B or Menu while its receipt is pending.
 report.get_by_role('textbox',name='What happened?').fill('Synthetic controller QA report.')
 choose(report.get_by_role('button',name='Send report'))
 expect(report.get_by_role('button',name='Close report')).to_be_disabled()
 tap(1);expect(report).to_be_visible()
 tap(9);expect(report).to_be_visible()
 assert len(pending)==len(sent)==1
 pending.pop().fulfill(status=201,json={'receipt':sent[0]['id']})
 expect(report.get_by_text('Report received:',exact=False)).to_be_visible()
 tap(1);expect(report).not_to_be_visible()
 assert len(sent)==1 and sent[0]['attachments']==[]
 expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
 assert not errors,errors
 print(f'{w}x{h}: repeated profiles reopen, B/Menu respect cancellation, unsent evidence discarded and report receipt protected.',flush=True)
 page.close()

with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for size in [(1280,720,'Compact'),(1920,1080,'TV')]:exercise(browser,*size)
 browser.close()
