"""Fresh browser: legacy career retains original ratings; new career uses versioned balance and reopens unchanged."""
import json,os
from playwright.sync_api import sync_playwright,expect
URL=os.getenv('GAME_URL','http://127.0.0.1:4235')
LEGACY=json.dumps({'version':1,'selectedTeamId':'bristol-breakers','results':[],'tactics':{},'savedAt':'2026-12-06T20:00:00.000Z'})
READ="""() => new Promise((resolve,reject)=>{const r=indexedDB.open('hardwood-dynasty-careers');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result, tx=db.transaction('careers'), q=tx.objectStore('careers').getAll();tx.oncomplete=()=>{db.close();resolve(q.result)};tx.onerror=()=>reject(tx.error)}})"""
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':720},accept_downloads=True,reduced_motion='reduce');p.set_default_timeout(45000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 button=lambda n:p.get_by_role('button',name=n,exact=True)
 p.goto(URL)
 p.evaluate("raw=>localStorage.setItem('hoop-dynasty-manager-save-v1',raw)",LEGACY)
 p.reload();button('Continue').click()
 expect(p.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
 button('Main menu').click();button('Load Game').click();button('Make a named copy of current career').click();p.get_by_label('Career name').fill('Legacy balance');button('Copy and continue').click()
 expect(p.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
 def saved(name):
  return json.loads(next(r['latest'] for r in p.evaluate(READ) if r['name']==name))
 button('Quick Sim My Next Game').click()
 p.wait_for_function("""() => new Promise(resolve=>{const r=indexedDB.open('hardwood-dynasty-careers');r.onsuccess=()=>{const db=r.result,q=db.transaction('careers').objectStore('careers').getAll();q.onsuccess=()=>{db.close();const row=q.result.find(x=>x.name==='Legacy balance');resolve(!!row&&!!JSON.parse(row.latest).selectedTeamState)}}})""")
 legacy=saved('Legacy balance');assert legacy['careerHistory'].get('portraitCohort',{}).get('talentBalance') is None
 def rating(save):return {r['id']:r['overall'] for r in save['selectedTeamState']['roster']}
 original=rating(legacy);assert original['bristol-1']==78 and len(original)==10
 button('Main menu').click();button('New GM Career').click(); button('Confirm manager profile').click()
 button('View club offer: Bristol Breakers').click();p.get_by_label('Career name').fill('Balanced career');button('Accept job').click()
 expect(p.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
 new=saved('Balanced career');assert new['careerHistory']['portraitCohort']['talentBalance']==2
 balanced=rating(new);assert balanced!=original and len(balanced)==12
 assert max(balanced.values())>=80 and min(balanced.values())<=65
 p.get_by_role('button',name='Quick Sim My Next Game',exact=True).click()
 button('Main menu').click();button('Load Game').click()
 after_game=rating(saved('Balanced career'));assert saved('Balanced career')['results']
 button('Open Legacy balance').click();expect(p.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
 assert rating(saved('Legacy balance'))==original
 button('Main menu').click();button('Load Game').click();button('Open Balanced career').click()
 expect(p.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
 assert rating(saved('Balanced career'))==after_game
 p.reload();button('Continue').click();expect(p.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
 assert saved('Balanced career')['careerHistory']['portraitCohort']['talentBalance']==2
 assert not errors,errors
 print('Old career ratings remain unchanged; new versioned ratings survive match, career switching and reload.')
 b.close()
