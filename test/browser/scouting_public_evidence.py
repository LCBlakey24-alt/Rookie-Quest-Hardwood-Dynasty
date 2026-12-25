"""Disposable browser career exercising public registration, career history and conflicting scout reports."""
import base64,copy,gzip,json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':720},accept_downloads=True,reduced_motion='reduce');p.set_default_timeout(90000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));button=lambda n:p.get_by_role('button',name=n,exact=True)
 out=Path(os.getenv('SCOUT_EVIDENCE_SCREENSHOT_DIR','/tmp/scout-evidence-previews'));out.mkdir(parents=True,exist_ok=True)
 p.goto(URL)
 for n in ['New GM Career','Confirm manager profile','View club offer: Bristol Breakers']:button(n).click()
 p.get_by_label('Career name').fill('Public evidence baseline');button('Accept job').click()
 def menu():
  button('Main menu').click();button('Load Game').click()
 menu()
 with p.expect_download() as d:button('Export Public evidence baseline').click()
 data=Path(d.value.path()).read_bytes();prefix=b'hardwood-gzip-v1:';save=json.loads(gzip.decompress(base64.b64decode(data[len(prefix):])) if data.startswith(prefix) else data)
 baseline=copy.deepcopy(save)
 stint=dict(playerId='ops-06-p5',teamId='ops-06',clubName='Brisbane Firetails',games=4,minutes=80,points=20,rebounds=10,assists=5)
 veteran={**save['selectedTeamState']['roster'][0],'id':'public-career-free-agent-fixture','name':'Recorded Veteran Fixture','age':33}
 newcomer={**veteran,'id':'unsigned-newcomer-fixture','name':'Unsigned Newcomer Fixture','age':19}
 for player in (veteran,newcomer):
  for key in ('contract','nextSeasonContract','loan'):player.pop(key,None)
 save['careerHistory']['freeAgentMarket']=[{'player':veteran},{'player':newcomer}]
 past={**stint,'playerId':veteran['id'],'games':12,'minutes':360,'points':180}
 save['careerHistory']['resultArchive']=[dict(seasonNumber=1,regularSeasonResults=[],playoffResults=[],otherTradeStints={'league':[stint,past],'playoffs':[]})]
 def import_career(value,name):
  p.get_by_label('Import a save file').set_input_files({'name':'public-evidence.json','mimeType':'application/json','buffer':json.dumps(value).encode()})
  p.get_by_label('Career name').fill(name);button('Import and continue').click()
 def profile(name='Aaron Harris'):
  nav=p.get_by_role('navigation',name='Main navigation');expect(nav).to_be_visible()
  group=nav.get_by_role('button',name='Recruitment',exact=True)
  if group.get_attribute('aria-expanded')=='false':group.click()
  expect(group).to_have_attribute('aria-expanded','true')
  nav.get_by_role('button',name='Transfer market',exact=True).click();button('All Players').click()
  directory=p.get_by_role('region',name='World player directory')
  directory.get_by_role('searchbox',name='Search player').fill(name);button(name).click()
  dialog=p.get_by_role('dialog',name='Player profile');expect(dialog).to_be_visible();return dialog
 def value(dialog,label):
  return dialog.locator('dt',has_text=re.compile('^'+label+'$')).locator('..').locator('dd')
 def broad(dialog,source):
  expect(value(dialog,'Overall')).to_have_text(re.compile(r'^\d+–\d+ · \d+% estimate confidence$'))
  expect(value(dialog,'Expected Peak')).to_have_text('Unknown')
  expect(dialog.get_by_text(source,exact=False)).to_be_visible()
 def transfer():
  button('Back to previous screen').click();button('Recruit players').click()
  p.get_by_label('Search players and clubs').fill('Aaron Harris')
  return p.get_by_role('region',name='Player knowledge')
 import_career(baseline,'Registration only')
 d=profile();broad(d,'Registration context');p.screenshot(path=str(out/'aaron-registration-only.png'))
 knowledge=transfer();expect(knowledge).to_contain_text('Registered player');expect(knowledge).to_contain_text('Estimated overall');menu()
 import_career(save,'Registered public evidence')
 d=profile();broad(d,'Public career context');p.screenshot(path=str(out/'aaron-public-profile.png'))
 d.get_by_role('button',name='Core skills',exact=True).click()
 # The bounded attribute pages must be traversed at 720p; neither rating may be skipped.
 found=set()
 for _ in range(12):
  for label,expected in [('Passing','public assist proxy'),('Free throws','Unknown')]:
   rating=value(d,label)
   if rating.count():
    if label=='Passing':expect(rating).to_contain_text(expected)
    else:expect(rating).to_have_text(expected)
    found.add(label)
  if len(found)==2:break
  next_page=d.get_by_role('button',name='Next attributes',exact=True)
  assert next_page.is_enabled(),f'Bounded traversal ended before finding both required ratings: {found}'
  next_page.click()
 assert found=={'Passing','Free throws'}
 p.screenshot(path=str(out/'aaron-public-skill-proxies.png'))
 d.get_by_role('button',name='Overview',exact=True).click()
 knowledge=transfer();expect(knowledge).to_contain_text('Public profile');expect(knowledge).to_contain_text('Estimated overall');p.screenshot(path=str(out/'aaron-public-transfer.png'))
 d=profile('Recorded Veteran Fixture');broad(d,'Public career context');p.screenshot(path=str(out/'free-agent-public-history.png'));button('Back to previous screen').click()
 d=profile('Unsigned Newcomer Fixture');expect(value(d,'Overall')).to_have_text('Unknown');expect(value(d,'Expected Peak')).to_have_text('Unknown');p.screenshot(path=str(out/'free-agent-no-evidence.png'));button('Back to previous screen').click();menu()
 save['careerHistory']['recruitmentReports']=[dict(playerId='ops-06-p5',focus=focus,author='Fixture scout '+str(i),season=1,gamesPlayed=0,bands=[],overallBand={'low':low,'high':high}) for i,(focus,low,high) in enumerate([('Spacing',25,30),('Creation',25,30),('Defence',90,95)])]
 import_career(save,'Contradictory scout evidence')
 d=profile();expect(value(d,'Overall')).to_have_text(re.compile(r'^25–95 · \d+% estimate confidence$'));p.screenshot(path=str(out/'aaron-disagreeing-reports.png'))
 knowledge=transfer();expect(knowledge).to_contain_text('Estimated overall 25–95');expect(knowledge).to_contain_text('Multiple observations');p.screenshot(path=str(out/'aaron-disagreeing-transfer.png'))
 assert not errors,errors;b.close();print('Registered debutant, public veteran, unattached newcomer and conflicting scout report profiles verified.')
