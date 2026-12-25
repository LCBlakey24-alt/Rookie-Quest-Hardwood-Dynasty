from playwright.sync_api import sync_playwright,expect
import json,base64,time,os,threading,http.server
from pathlib import Path
from functools import partial
from urllib.parse import urlsplit,parse_qs
# Serve built assets only, with all Auth/campaign requests intercepted by this synthetic test.
class BuiltHandler(http.server.SimpleHTTPRequestHandler):
 def translate_path(self,path):
  if path=='/':path='/public-beta/index.html'
  return super().translate_path(path)
 def log_message(self,*args):pass
dist=Path(__file__).resolve().parents[2]/'public-beta'/'.build'/'ui'
assert (dist/'public-beta'/'index.html').is_file()
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),partial(BuiltHandler,directory=str(dist)))
threading.Thread(target=server.serve_forever,daemon=True).start()
URL=f'http://127.0.0.1:{server.server_port}/'
PROVIDER='https://abcdefghijklmnopqrst.supabase.co'
EMAIL='adult@example.invalid'
PASS='local-pass-123456'
NEW='new-pass-12345678'
ID='00000000-0000-4000-8000-000000000001'
token=base64.urlsafe_b64encode(b'{"alg":"HS256","typ":"JWT"}').decode().rstrip('=')+'.'+base64.urlsafe_b64encode(json.dumps({'sub':ID,'exp':int(time.time())+3600}).encode()).decode().rstrip('=')+'.synthetic'
state={'registered':False,'confirmed':False,'approved':False,'password':PASS,'recovery':False,'last_signup':None}
config={'accountMode':'verified-approved-invite-v1','privacyScope':'owner-internal-v1','supabaseUrl':PROVIDER,'publishableKey':'sb_publishable_synthetic_12345678901234567890','apiBasePath':'/api/private-league','timedDaysAvailable':False,'writeMode':'safe','supportEmail':'support@example.invalid','admissionsOpen':True}
def user():return {'id':ID,'email':EMAIL,'is_anonymous':False,'email_confirmed_at':'2026-12-25T00:00:00Z' if state['confirmed'] else None,'app_metadata':{'hardwood_beta_admission':'approved-adult-v1'} if state['approved'] else {},'user_metadata':{},'aud':'authenticated','role':'authenticated','created_at':'2026-12-25T00:00:00Z'}
def session():return {'access_token':token,'refresh_token':'synthetic-refresh','expires_in':3600,'token_type':'bearer','user':user()}
def respond(route,obj,status=200):
 route.fulfill(status=status,content_type='application/json',body=json.dumps(obj),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'})
def handle(route):
 r=route.request;path=urlsplit(r.url).path
 if r.method=='OPTIONS':route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'});return
 body=r.post_data_json if r.method in ['POST','PUT'] and r.post_data else {}
 if path.endswith('/signup'):
  state['last_signup']=body;state['registered']=True;respond(route,user());return
 if path.endswith('/verify'):
  if body.get('type')=='email' and body.get('token_hash')=='a'*64 and not state['confirmed']:state['confirmed']=True;respond(route,session());return
  if body.get('type')=='recovery' and body.get('token_hash')=='b'*64 and state['recovery']:state['recovery']=False;respond(route,session());return
  respond(route,{'message':'expired'},400);return
 if path.endswith('/token'):
  if state['confirmed'] and body.get('password')==state['password']:respond(route,session());return
  respond(route,{'message':'invalid'},400);return
 if path.endswith('/user'):
  if r.method=='PUT':state['password']=body['password']
  respond(route,user());return
 if path.endswith('/recover'):state['recovery']=True;respond(route,{});return
 if path.endswith('/resend'):respond(route,{});return
 if path.endswith('/logout'):respond(route,{});return
 respond(route,{},404)
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 ctx=browser.new_context(viewport={'width':915,'height':412},has_touch=True,is_mobile=True)
 ctx.route(PROVIDER+'/**',handle)
 ctx.route(URL+'public-beta-config.json',lambda r:respond(r,config))
 ctx.route(URL+'api/private-league/worlds',lambda r:respond(r,{'campaigns':[],'nextCursor':None},200 if state['approved'] else 401))
 page=ctx.new_page();page.set_default_timeout(15000)
 page.goto(URL,wait_until='domcontentloaded')
 def privacy():
  page.get_by_role('button',name='Privacy notice',exact=True).click()
  dialog=page.get_by_role('dialog',name='Privacy notice')
  expect(dialog).to_be_visible()
  for text in ['Lewis Blakey','Supabase','Render','Resend','Google Gmail','Internal test only','United States','7 days','Information Commissioner','does not claim that public beta privacy review']:
   assert text in dialog.inner_text(), 'Missing privacy content: '+text
  expect(dialog.get_by_role('link',name='support@example.invalid')).to_have_attribute('href','mailto:support@example.invalid')
  assert dialog.evaluate('(d)=>d.getBoundingClientRect().height<=innerHeight && d.getBoundingClientRect().width<=innerWidth')
  assert dialog.locator('.beta-privacy-content').evaluate('(d)=>d.scrollHeight>d.clientHeight')
  page.keyboard.press('Escape')
  expect(dialog).not_to_be_visible()
 privacy()
 assert state['last_signup'] is None
 page.get_by_role('button',name='Create account',exact=True).click()
 privacy()
 assert state['last_signup'] is None
 page.get_by_label('Email',exact=True).fill(EMAIL);page.get_by_label('Password',exact=True).fill(PASS)
 expect(page.get_by_role('button',name='Create account',exact=True)).to_be_disabled()
 page.locator('input[type=checkbox]').check()
 page.get_by_role('button',name='Create account',exact=True).click()
 expect(page.get_by_text('If this address is eligible',exact=False)).to_be_visible()
 assert state['registered'] and not state['confirmed'] and state['last_signup']['data']['hardwood_adult_declaration'] and state['last_signup']['data']['hardwood_beta_notice_version']==3 and state['last_signup']['data']['hardwood_beta_notice_scope']=='owner-internal-v1'
 page.goto(URL+'#type=email&token_hash='+'a'*64,wait_until='domcontentloaded')
 expect(page.get_by_role('button',name='Verify email',exact=True)).to_be_visible()
 assert not state['confirmed'] and not urlsplit(page.url).fragment
 page.get_by_role('button',name='Verify email',exact=True).click()
 expect(page.get_by_text('Email verified. Sign in after beta approval.',exact=True)).to_be_visible()
 page.get_by_label('Email',exact=True).fill(EMAIL);page.get_by_label('Password',exact=True).fill(PASS);page.get_by_role('button',name='Sign in',exact=True).click()
 expect(page.get_by_text('Sign-in unavailable.',exact=False)).to_be_visible()
 state['approved']=True
 page.get_by_label('Email',exact=True).fill(EMAIL);page.get_by_label('Password',exact=True).fill(PASS);page.get_by_role('button',name='Sign in',exact=True).click()
 expect(page.get_by_role('button',name='Sign out',exact=True)).to_be_visible()
 privacy()
 page.get_by_role('button',name='Sign out',exact=True).click()
 page.get_by_role('button',name='Forgot password?',exact=True).click();page.get_by_label('Email',exact=True).fill(EMAIL);page.get_by_role('button',name='Send reset link',exact=True).click()
 expect(page.get_by_text('If this address is eligible',exact=False)).to_be_visible()
 assert state['recovery']
 page.goto(URL+'#type=recovery&token_hash='+'b'*64,wait_until='domcontentloaded')
 page.get_by_role('button',name='Continue password reset',exact=True).click()
 page.get_by_label('New password',exact=True).fill(NEW);page.get_by_label('Repeat new password',exact=True).fill(NEW)
 page.get_by_role('button',name='Change password',exact=True).click()
 expect(page.get_by_text('Password changed. Sign in with your new password.',exact=True)).to_be_visible()
 assert state['password']==NEW
 assert not any('sb-' in k for k in page.evaluate('Object.keys(localStorage)'))
 if os.getenv('HC_QA_SCREENSHOT'):page.screenshot(path=os.environ['HC_QA_SCREENSHOT'],full_page=True)
 browser.close();server.shutdown();server.server_close()
 print('Actual built account UI: privacy notice before registration and in signed-in league, adult signup gated, explicit verification, approval denied then accepted, signout, password recovery and memory-only storage. Synthetic provider only.')
