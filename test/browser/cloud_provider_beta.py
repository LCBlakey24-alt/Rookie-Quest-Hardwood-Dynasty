"""UI integration using a synthetic Supabase HTTP boundary, not production account tests.
Run with a Vite test build/server and VITE_HARDWOOD_CLOUD_BETA=true,
VITE_HARDWOOD_CLOUD_URL=https://hc-test.supabase.co,
VITE_HARDWOOD_CLOUD_PUBLISHABLE_KEY=sb_publishable_test.
Database authorization is independently tested by db/hardwood/checkpoint-policy-test.sql.
"""
import os,json,time,base64,hashlib
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright,expect
URL=os.environ.get('GAME_URL','http://127.0.0.1:4261/')
ACCOUNTS={'one@example.invalid':'ca100000-0000-4000-8000-000000000001','two@example.invalid':'ca100000-0000-4000-8000-000000000002'}
records={}
challenge={}
updates=[]
def b64(x): return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
def user(email):
    return {'id':ACCOUNTS[email],'email':email,'aud':'authenticated','role':'authenticated','app_metadata':{'provider':'email'},'user_metadata':{},'email_confirmed_at':'2026-12-24T00:00:00Z','created_at':'2026-12-24T00:00:00Z','is_anonymous':False}
def access(email):
    return b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':ACCOUNTS[email],'email':email,'role':'authenticated','aud':'authenticated','exp':int(time.time()+3600)})+'.synthetic'
def test_route(route):
    req=route.request; parsed=urlparse(req.url); query=parse_qs(parsed.query); path=parsed.path
    headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,DELETE,OPTIONS','content-type':'application/json'}
    if req.method=='OPTIONS':return route.fulfill(status=200,headers=headers,body='')
    def reply(data,status=200):return route.fulfill(status=status,headers=headers,body=json.dumps(data))
    if path=='/auth/v1/recover':
        body=req.post_data_json
        assert query['redirect_to']==[URL.rstrip('/')+'/?account=recovery'],query
        assert body['code_challenge_method']=='s256',body
        challenge['recover']=body['code_challenge']
        return reply({})
    if path=='/auth/v1/authorize':
        assert query['provider']==['google']
        assert query['redirect_to']==[URL.rstrip('/')+'/?account=signin'],query
        assert query['code_challenge_method']==['s256']
        challenge['google']=query['code_challenge'][0]
        return route.fulfill(status=302,headers={**headers,'location':URL.rstrip('/')+'/?account=signin&code=mock-google'},body='')
    if path=='/auth/v1/token':
        if query.get('grant_type')==['pkce']:
            body=req.post_data_json
            value=base64.urlsafe_b64encode(hashlib.sha256(body['code_verifier'].encode()).digest()).decode().rstrip('=')
            code=body['auth_code']; key='google' if code=='mock-google' else 'recover'
            assert value==challenge[key],(key,value)
            email='two@example.invalid' if key=='google' else 'one@example.invalid'
        else:email=req.post_data_json['email']
        if email not in ACCOUNTS:return reply({'message':'bad login'},400)
        return reply({'access_token':access(email),'refresh_token':'test-refresh-'+email,'token_type':'bearer','expires_in':3600,'user':user(email)})
    if path=='/auth/v1/logout':return reply({},204)
    token=req.headers.get('authorization','').removeprefix('Bearer ')
    email=next((e for e in ACCOUNTS if access(e).split('.')[1][:30]==token.split('.')[1][:30]),None) if token.count('.')==2 else None
    # Decode actor from the mock token only; real Supabase verifies signature.
    if token.count('.')==2:
        try:email=json.loads(base64.urlsafe_b64decode(token.split('.')[1]+'==='))['email']
        except Exception:email=None
    if not email or email not in ACCOUNTS:return reply({'message':'unauthorized'},401)
    owner=ACCOUNTS[email]
    if path=='/auth/v1/user':
        if req.method=='PUT':
            assert req.post_data_json['password']=='new-mock-password'
            updates.append(email)
        return reply(user(email))
    if path!='/rest/v1/hc_career_checkpoints':return reply({},404)
    def metadata(row):return {k:v for k,v in row.items() if k not in ['owner_id','payload']}
    if req.method=='POST':
        row=req.post_data_json;assert row['owner_id']==owner
        index=(owner,row['career_id'],row['revision'])
        if index in records:return reply({'code':'23505','message':'duplicate'},409)
        row['created_at']='2026-12-24T21:00:00Z';records[index]=row
        return reply(metadata(row),201)
    matches=[row for (uid,_,_),row in records.items() if uid==owner and all(not query.get(k) or query[k][0]=='eq.'+str(row[k]) for k in ('career_id','revision'))]
    if req.method=='DELETE':
        for row in matches:records.pop((owner,row['career_id'],row['revision']))
        return reply([{'career_id':r['career_id']} for r in matches])
    if query.get('select')==['payload,label']:
        return reply({k:matches[0][k] for k in ('payload','label')}) if len(matches)==1 else reply({},404)
    return reply([metadata(row) for row in matches])
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    ctx=browser.new_context(viewport={'width':1280,'height':720})
    ctx.route('https://hc-test.supabase.co/**',test_route)
    page=ctx.new_page();page.set_default_timeout(30000);page.on('pageerror',lambda e: print('PAGE ERROR',e,flush=True));page.on('console',lambda m: print('CONSOLE',m.type,m.text,flush=True) if m.type=='error' else None)
    page.goto(URL)
    page.get_by_role('button',name='New GM Career').click(); page.get_by_role('button',name='Confirm manager profile').click()
    page.get_by_role('button',name='View club offer: Bristol Breakers').click()
    page.get_by_label('Career name').fill('Cloud Test Bristol')
    page.get_by_role('button',name='Accept job',exact=True).click()
    skip=page.get_by_role('button',name='Skip tutorial')
    if skip.is_visible():skip.click()
    expect(page.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
    page.get_by_role('button',name='Main menu',exact=True).click()
    page.get_by_role('button',name='Load Game',exact=True).click()
    cloud=page.get_by_role('region',name='Cloud accounts and backups')
    
    try:expect(cloud).to_be_visible(timeout=15000)
    except Exception:
        print('DETAILS',page.locator('details').all_text_contents(),flush=True);raise
    def signin(email):
        cloud.get_by_label('Email',exact=True).fill(email)
        cloud.get_by_label('Password',exact=True).fill('test-password-only')
        cloud.get_by_role('button',name='Sign in',exact=True).click()
        expect(cloud.get_by_text('Signed in as '+email+'.')).to_be_visible()
    signin('one@example.invalid')
    cloud.get_by_role('button',name='Back up last saved checkpoint').click()
    expect(cloud.get_by_text('Cloud backup saved. Your local career is unchanged.')).to_be_visible()
    assert len(records)==1
    cloud.get_by_role('button',name='Back up last saved checkpoint').click()
    expect(cloud.get_by_text('This saved checkpoint is already backed up.')).to_be_visible()
    assert len(records)==1
    cloud.get_by_role('button',name='Sign out',exact=True).click()
    signin('two@example.invalid')
    expect(cloud.get_by_text('No cloud checkpoints shown.')).to_be_visible()
    assert cloud.get_by_role('button',name='Restore as new career').count()==0
    cloud.get_by_role('button',name='Sign out',exact=True).click()
    signin('one@example.invalid')
    cloud.get_by_role('button',name='Restore as new career').click()
    expect(page.get_by_role('heading',name='Import this career?')).to_be_visible()
    page.get_by_role('button',name='Import and continue').click()
    expect(page.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
    page.get_by_role('button',name='Main menu',exact=True).click()
    page.get_by_role('button',name='Load Game',exact=True).click()
    expect(page.get_by_role('heading',name='Cloud Test Bristol',exact=True)).to_be_visible()
    expect(page.get_by_role('heading',name='Cloud Test Bristol (Cloud copy)',exact=False)).to_be_visible()
    cloud.get_by_role('button',name='Sign out',exact=True).click()
    cloud.get_by_role('button',name='Sign in with Google').click()
    expect(cloud.get_by_text('Signed in as two@example.invalid.')).to_be_visible()
    expect(cloud.get_by_text('No cloud checkpoints shown.')).to_be_visible()
    assert 'code=' not in page.url
    cloud.get_by_role('button',name='Sign out',exact=True).click()
    # Hand-crafted recovery URL may open the panel, but cannot update a password.
    page.goto(URL.rstrip('/')+'/?account=recovery')
    expect(cloud.get_by_text('Waiting for a verified password recovery session.',exact=False)).to_be_visible()
    assert cloud.get_by_role('button',name='Set new password').count()==0
    cloud.get_by_role('button',name='Close recovery and sign out').click()
    cloud.get_by_label('Email',exact=True).fill('one@example.invalid')
    cloud.get_by_role('button',name='Send password reset link').click()
    expect(cloud.get_by_text('If the address is eligible',exact=False)).to_be_visible()
    page.goto(URL.rstrip('/')+'/?account=recovery&code=mock-recover')
    expect(cloud.get_by_text('Verified recovery session for one@example.invalid.',exact=False)).to_be_visible()
    assert cloud.get_by_role('button',name='Restore as new career').count()==0
    cloud.get_by_label('New password',exact=True).fill('new-mock-password')
    cloud.get_by_label('Repeat new password',exact=True).fill('wrong-mock-password')
    expect(cloud.get_by_role('button',name='Set new password')).to_be_disabled()
    cloud.get_by_label('Repeat new password',exact=True).fill('new-mock-password')
    cloud.get_by_role('button',name='Set new password').click()
    expect(cloud.get_by_text('Password changed. Sign in again with your new password.')).to_be_visible()
    assert updates==['one@example.invalid']
    assert 'account=' not in page.url and 'code=' not in page.url
    assert len(records)==1
    expect(page.get_by_role('heading',name='Cloud Test Bristol',exact=True)).to_be_visible()
    expect(page.get_by_role('heading',name='Cloud Test Bristol (Cloud copy)',exact=False)).to_be_visible()
    print('Two mock identities, local career preservation, real SDK PKCE Google callback, guarded same-browser recovery and reset verified.')
    browser.close()
