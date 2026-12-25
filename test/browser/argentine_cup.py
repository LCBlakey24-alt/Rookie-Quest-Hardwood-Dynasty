"""Real independent APL cup workbench, managed match, replay-safe save and separate standings."""
import os,json
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
URL=os.getenv('GAME_URL','http://127.0.0.1:4248')
fixtures=Path(os.getenv('ARGENTINE_CUP_FIXTURE_DIR','/tmp/argentine-cup-fixtures'))
metadata=json.loads((fixtures/'metadata.json').read_text())
shots=Path(os.getenv('ARGENTINE_CUP_SCREENSHOTS','/tmp/argentine-cup-previews'));shots.mkdir(parents=True,exist_ok=True)
READ="""() => new Promise((resolve,reject)=>{
 const open=indexedDB.open('hardwood-dynasty-careers');open.onerror=()=>reject(open.error);
 open.onsuccess=()=>{const db=open.result,tx=db.transaction(['careers','selection']);tx.onerror=()=>reject(tx.error);
 const sel=tx.objectStore('selection').get('current');sel.onsuccess=()=>{const row=tx.objectStore('careers').get(sel.result);tx.oncomplete=()=>{db.close();resolve(row.result?.latest)}}};
 }).then(async raw=>{if(!raw)throw Error('No save');const pre='hardwood-gzip-v1:';if(!raw.startsWith(pre))return JSON.parse(raw);
 const bytes=Uint8Array.from(atob(raw.slice(pre.length)),c=>c.charCodeAt(0));
 return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text())})"""
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce');p.set_default_timeout(60000)
 errors=[];layout_errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 b=lambda name:p.get_by_role('button',name=name,exact=True)
 panel=p.get_by_role('region',name='Argentine Midseason Cup')
 def import_save(page,name,path):
  page.goto(URL);page.get_by_role('button',name='Load Game',exact=True).click()
  page.get_by_label('Import a save file').set_input_files(str(path))
  page.get_by_label('Career name').fill(name)
  page.get_by_role('button',name='Import and continue',exact=True).click()
 def nav(page,name,group):
  menu=page.get_by_role('navigation',name='Main navigation')
  desired=menu.get_by_role('button',name=name,exact=True)
  toggle=menu.get_by_role('button',name=group,exact=True)
  if not desired.is_visible():
   expect(toggle).to_be_visible()
   if toggle.get_attribute('aria-expanded')!='true':toggle.click()
  expect(desired).to_be_visible()
  desired.click()
 def read_until(test):
  for _ in range(100):
   try:
    save=p.evaluate(READ)
    if test(save):return save
   except Exception:pass
   p.wait_for_timeout(200)
  raise AssertionError('Snapshot did not settle')
 def archive(s):return s['careerHistory'].get('argentineCups',[])
 def games(s):return archive(s)[0]['games'] if archive(s) else []
 def unchanged(s):
  assert len(s['results'])==metadata['regularCount'],len(s['results'])
  assert s['playoffResults']==[] and s['careerHistory']['champions']==[]
  assert not s['careerHistory'].get('matchdayReceipts'),s['careerHistory'].get('matchdayReceipts')
 def fit(label):
  p.locator('.achievement-notice').wait_for(state='hidden')
  for w,h in [(1920,1080),(1280,720),(844,390)]:
   p.set_viewport_size({'width':w,'height':h});p.evaluate('scrollTo(0,0)');p.wait_for_timeout(160)
   expect(panel).to_be_visible();p.screenshot(path=str(shots/f'{label}-{w}x{h}.png'))
   try:
    bounds=panel.bounding_box();assert bounds and bounds['x']>=-1 and bounds['y']>=-1 and bounds['x']+bounds['width']<=w+1 and bounds['y']+bounds['height']<=h+1,(label,w,h,bounds)
    assert p.evaluate('document.documentElement.scrollHeight<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1'),(label,w,h,p.evaluate('document.documentElement.scrollHeight'))
    for c in panel.get_by_role('button').all():
     r=c.bounding_box();assert r and r['x']>=-1 and r['y']>=-1 and r['x']+r['width']<=w+1 and r['y']+r['height']<=h+1,(label,w,h,r)
     if c.is_enabled():assert c.evaluate('el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}'),(label,w,h,c.inner_text())
   except AssertionError as err:
    layout_errors.append(str(err));print('LAYOUT FAILURE',err,flush=True)
  p.set_viewport_size({'width':1280,'height':720})
 def calendar_cup(label,completed=False):
  nav(p,'Schedule','Competition')
  b('Month view').click()
  modal=p.get_by_role('dialog',name='Season calendar',exact=True)
  expect(modal).to_be_visible()
  for _ in range(12):
   if modal.locator('.full-month-cell [data-purpose=cup]').count()>0:break
   if b('Next month').is_enabled():b('Next month').click()
   else:break
  marker=modal.locator('.full-month-cell:has([data-purpose=cup])').first
  expect(marker).to_be_visible();marker.click()
  for _ in range(12):
   if modal.get_by_role('button',name='Open Argentine Cup').is_visible():break
   b('Next event').click()
  expect(modal.get_by_role('button',name='Open Argentine Cup')).to_be_visible()
  expect(modal.locator('.calendar-event-page [data-purpose=cup]')).to_be_visible()
  expect(modal.locator('.calendar-event-page [data-purpose=league]')).to_have_count(0)
  if completed:expect(modal.get_by_text('Final · Neutral court',exact=False)).to_be_visible()
  else:expect(modal.get_by_text('Scheduled · Neutral court',exact=False)).to_be_visible()
  for w,h in [(1920,1080),(1280,720),(915,412),(844,390)]:
   p.set_viewport_size({'width':w,'height':h});p.evaluate('document.fonts.ready')
   geom=modal.evaluate('el=>[el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight]')
   assert geom[1]<=geom[0]+1 and geom[3]<=geom[2]+1,(label,w,h,geom)
   p.screenshot(path=str(shots/f'{label}-{w}x{h}.png'))
  p.set_viewport_size({'width':1280,'height':720})
  modal.get_by_role('button',name='Open Argentine Cup').click()
  expect(panel).to_be_visible();expect(modal).to_have_count(0)
 import_save(p,'Cup QA',fixtures/'new-cup.json')
 b('Go to Argentine Cup').click()
 expect(panel).to_contain_text('Cup window open')
 before=read_until(lambda s:len(archive(s))==1)
 unchanged(before);assert metadata['clubId'] in archive(before)[0]['qualifiers']
 frozen=archive(before)[0]['qualifiers']
 fit('pre-cup')
 calendar_cup('cup-calendar-pre')
 panel.get_by_role('button',name='Coach Live',exact=True).click()
 expect(p.locator('.live-coaching')).to_be_visible()
 pending=read_until(lambda s:bool(s.get('pendingMatch')))
 unchanged(pending);assert pending['pendingMatch']['fixtureId'].startswith('apl-cup-v1')
 p.reload();b('Continue').click();expect(p.locator('.live-coaching')).to_be_visible()
 p.locator('.match-view').get_by_role('button',name='2D court').click()
 p.get_by_role('combobox',name='Playback speed').select_option('Fast')
 b('Full court').click()
 for i in range(80):
  if b('View Results').is_visible():b('View Results').click();break
  if b('Advance to next period').is_visible():b('Advance to next period').click()
  elif b('Finish this minute').is_visible():b('Finish this minute').click()
  else:b('Play Next Minute').click()
 else:raise AssertionError('Actual cup live game did not finish')
 expect(panel).to_be_visible()
 after=read_until(lambda s:len(games(s))==1)
 unchanged(after);assert archive(after)[0]['qualifiers']==frozen
 assert games(after)[0]['box']['home'] and games(after)[0]['box']['away']
 assert not after['pendingMatch']
 assert after['selectedTeamState']['roster']!=before['selectedTeamState']['roster'],'Managed match should affect real roster'
 panel.get_by_role('button',name='Report',exact=True).first.click()
 expect(panel.get_by_role('table',name='Cup box score')).to_be_visible();fit('report')
 panel.get_by_role('button',name='Bracket',exact=True).click()
 panel.get_by_role('button',name='Simulate semifinal 2',exact=True).click() if panel.get_by_role('button',name='Simulate semifinal 2',exact=True).count() else panel.get_by_role('button',name='Simulate semifinal 1',exact=True).click()
 second=read_until(lambda s:len(games(s))==2);unchanged(second)
 # The actual managed winner may or may not qualify; handle either result.
 quick=panel.get_by_role('button',name='Quick Sim',exact=True)
 if quick.count() and quick.is_enabled():
  panel.get_by_role('button',name='Quick Sim',exact=True).click()
 else:panel.get_by_role('button',name='Simulate final',exact=True).click()
 done=read_until(lambda s:len(games(s))==3);unchanged(done)
 expect(panel.get_by_role('status')).to_contain_text('won the cup')
 fit('completed')
 calendar_cup('cup-calendar-complete',completed=True)
 p.reload();b('Continue').click();nav(p,'Argentine cup','Competition')
 expect(panel.get_by_role('status')).to_contain_text('won the cup')
 after_reload=read_until(lambda s:len(games(s))==3);unchanged(after_reload)
 assert archive(after_reload)==archive(done)
 nav(p,'Dashboard','Front office');b('Quick Sim My Next Game').click()
 next_save=read_until(lambda s:len(s['results'])>metadata['regularCount'])
 assert archive(next_save)==archive(done)
 # Legacy careers do not retroactively acquire a cup or block their regular calendar.
 legacy=browser.new_page(viewport={'width':1280,'height':720})
 import_save(legacy,'Legacy APL QA',fixtures/'legacy.json')
 expect(legacy.locator('button[aria-label="Argentine cup"]')).to_have_count(0)
 assert not legacy.evaluate(READ)['careerHistory'].get('argentineCupVersion')
 # Genuine new-career creation enables the new format, never later legacy saves.
 fresh=browser.new_page(viewport={'width':1280,'height':720})
 fresh.goto(URL)
 for label in ('New GM Career','Confirm manager profile'):
  fresh.get_by_role('button',name=label,exact=True).click()
 fresh.get_by_role('searchbox',name='Search all clubs').fill(metadata['clubName'])
 fresh.get_by_role('button',name='View club offer: '+metadata['clubName'],exact=True).click()
 fresh.get_by_role('button',name='Accept job',exact=True).click()
 nav(fresh,'Argentine cup','Competition');expect(fresh.get_by_role('region',name='Argentine Midseason Cup')).to_contain_text('Awaiting first-half results')
 assert fresh.evaluate(READ)['careerHistory']['argentineCupVersion']==1
 # Real mobile pointer/tap in the imported due cup.
 touch=browser.new_page(viewport={'width':844,'height':390},has_touch=True,reduced_motion='reduce')
 import_save(touch,'Touch APL QA',fixtures/'new-cup.json')
 touch.get_by_role('button',name='Go to Argentine Cup',exact=True).tap()
 touch_panel=touch.get_by_role('region',name='Argentine Midseason Cup')
 expect(touch_panel).to_be_visible();touch.locator('.achievement-notice').wait_for(state='hidden');touch.evaluate('scrollTo(0,0)')
 touch.screenshot(path=str(shots/'touch-844x390.png'))
 assert touch.evaluate('document.documentElement.scrollHeight<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1')
 for control in touch_panel.get_by_role('button').all():
  r=control.bounding_box();assert r and r['height']>=43.5 and r['y']>=-1 and r['y']+r['height']<=391,r
  if control.is_enabled():assert control.evaluate('el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}')
 assert not errors,errors
 assert not layout_errors,layout_errors
 print('APL workbench: actual managed live match, native pending reload, CPU semifinal/final, separate scores/box/honour, bounded layouts, regular progression and legacy protection passed.',flush=True)
 browser.close()
