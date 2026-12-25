"""Actual career save, one completed-age-boundary fixture and private forecast UI."""
import os,re
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
URL=os.environ.get('GAME_URL','http://127.0.0.1:4173')
CAPTURE=Path('/tmp/hardwood-aging-previews');CAPTURE.mkdir(exist_ok=True)
FITS="""() => {
 const d=document.querySelector('dialog.world-player-profile[open]');
 if(!d||d.scrollHeight>d.clientHeight+1||d.scrollWidth>d.clientWidth+1||d.scrollTop>1)return {modal:!!d,actual:d&&[d.scrollWidth,d.scrollHeight],client:d&&[d.clientWidth,d.clientHeight]};
 return [...d.querySelectorAll('button,select,input')].filter(e=>!e.disabled&&e.getClientRects().length).flatMap(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return r.top<0||r.bottom>innerHeight+1||r.left<0||r.right>innerWidth+1||!(hit===e||e.contains(hit))||innerHeight<=500&&r.height<43.5?[{name:e.getAttribute('aria-label')||e.textContent.trim(),rect:[r.x,r.y,r.width,r.height],hit:hit?.tagName}]:[]});
}"""
def check(browser,w,h):
 page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce',has_touch=h<500)
 page.set_default_timeout(30000)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto(URL)
 def button(name):return page.get_by_role('button',name=name,exact=True)
 for name in ('New GM Career','Confirm manager profile','View club offer: Bristol Breakers','Accept job'):button(name).click()
 def open_directory():
  nav=page.get_by_role('navigation',name='Main navigation');menu=page.locator('button.gm-mobile-menu')
  expect(page.locator('.gm-career-view')).to_be_visible()
  if menu.is_visible() and menu.get_attribute('aria-expanded')!='true':menu.click()
  expect(nav).to_be_visible()
  group=nav.get_by_role('button',name='Recruitment',exact=True)
  if group.is_visible() and group.get_attribute('aria-expanded')!='true':group.click()
  nav.get_by_role('button',name='Transfer market',exact=True).click();button('All Players').click()
  directory=page.get_by_role('region',name='World player directory');expect(directory).to_be_visible()
  return directory
 def select(directory,name):
  directory.get_by_role('searchbox',name='Search player').fill(name);button(name).click()
  d=page.get_by_role('dialog',name='Player profile');expect(d).to_be_visible();return d
 def fits(name):
  page.evaluate("document.querySelector('dialog.world-player-profile[open]').scrollTop=0")
  page.wait_for_timeout(100)
  assert page.evaluate(FITS)==[],(w,h,name,page.evaluate(FITS))
  page.screenshot(path=str(CAPTURE/f'{w}x{h}-{name}.png'),animations='disabled')
 directory=open_directory()
 legacy=select(directory,'Dante Vale');expect(legacy.get_by_text('Est. peak age',exact=False)).to_have_count(0);fits('legacy-own')
 button('Back to previous screen').click()
 expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
 # Dev-only fixture: call the actual saved-career codec and new aging function
 # rather than inventing opaque fields. No production or live player records.
 result=page.evaluate("""async()=>{
 const {encodeLocalSeasonSave}=await import('/src/game/localSave.ts');
 const {readSelectedCareer,checkpointCareer}=await import('/src/game/namedSaves.ts');
 const {ageCareerPlayer}=await import('/src/game/careerPipeline.ts');
 const {competitions}=await import('/src/data/competitions.ts');
 const current=await readSelectedCareer();const s=current?.save;if(!s||!current.selection)throw Error('No fictional named save record');
 const ownTeam=s.selectedTeamState??competitions.BSBL.teams.find(t=>t.id===s.selectedTeamId);
 if(!ownTeam)throw Error('No fictional club');
 const own=ownTeam.roster.find(p=>p.name==='Dante Vale');
 if(!own)throw Error('Expected fictional own player');
 const other=competitions.NABL.teams[0];
 const aged=other.roster.map(p=>ageCareerPlayer(p,true));
 s.selectedTeamState={...ownTeam,roster:ownTeam.roster.map(p=>ageCareerPlayer(p,true))};
 s.currentSeason=2;s.careerHistory={...s.careerHistory,agingCurveStartSeason:2,rivalRosters:{...s.careerHistory.rivalRosters,[other.id]:aged}};
 await checkpointCareer(current.selection,s,encodeLocalSeasonSave(s));
 return {saved:'saved',external:aged[0].name,externalId:aged[0].id};
 }""")
 assert result['saved']=='saved',result
 page.reload();button('Continue').click();directory=open_directory()
 own=select(directory,'Dante Vale')
 expect(own.get_by_text(re.compile(r'Expected Peak.*Est\. peak age \d+–\d+'))).to_be_visible();fits('aged-own')
 button('Back to previous screen').click()
 directory.get_by_role('searchbox',name='Search player').fill(result['external']);directory.locator('[data-world-player="'+result['externalId']+'"]').click()
 external=page.get_by_role('dialog',name='Player profile');expect(external).to_be_visible()
 expect(external.get_by_text('Est. peak age',exact=False)).to_have_count(0)
 fits('external-fog')
 external.get_by_role('navigation',name='Player profile sections').get_by_role('button',name='Shooting',exact=True).click()
 assert all(v=='Unknown' for v in external.locator('.world-skill-grid dd').all_inner_texts())
 fits('external-shooting')
 assert not errors,errors
 print(f'{w}x{h}: legacy own no estimate; future aged own estimate persisted; aged external no peak-age disclosure; unscouted shooting hidden; bounded profile controls',flush=True)
 page.close()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for w,h in ((1280,720),(844,390)):check(browser,w,h)
 browser.close()
