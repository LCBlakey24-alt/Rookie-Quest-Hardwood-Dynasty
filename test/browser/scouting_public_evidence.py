"""Synthetic archive fixture preserves real stock Aaron Harris's implicit current deal.
No live career is changed; verify profile renders public evidence and disagreeing reports."""
import base64,gzip,json,os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox']);p=b.new_page(viewport={'width':1280,'height':720},accept_downloads=True,reduced_motion='reduce');p.set_default_timeout(90000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)));button=lambda n:p.get_by_role('button',name=n,exact=True)
 p.goto(URL)
 for n in ['New GM Career','Confirm manager profile','View club offer: Bristol Breakers']:button(n).click()
 p.get_by_label('Career name').fill('Public evidence baseline');button('Accept job').click()
 button('Main menu').click();button('Load Game').click()
 with p.expect_download() as d:button('Export Public evidence baseline').click()
 data=Path(d.value.path()).read_bytes();prefix=b'hardwood-gzip-v1:';save=json.loads(gzip.decompress(base64.b64decode(data[len(prefix):])) if data.startswith(prefix) else data)
 # Four recorded appearances deliberately isolated from an actual stock registration.
 stint=dict(playerId='ops-06-p5',teamId='ops-06',clubName='Brisbane Firetails',games=4,minutes=80,points=20,rebounds=10,assists=5)
 save['careerHistory']['resultArchive']=[dict(seasonNumber=1,regularSeasonResults=[],playoffResults=[],otherTradeStints={'league':[stint],'playoffs':[]})]
 def import_career(value,name):
  p.get_by_label('Import a save file').set_input_files({'name':'public-evidence.json','mimeType':'application/json','buffer':json.dumps(value).encode()});p.get_by_label('Career name').fill(name);button('Import and continue').click()
 def profile():
  nav=p.get_by_role('navigation',name='Main navigation');expect(nav).to_be_visible();group=nav.get_by_role('button',name='Recruitment',exact=True)
  if group.get_attribute('aria-expanded')=='false':group.click()
  expect(group).to_have_attribute('aria-expanded','true');nav.get_by_role('button',name='Transfer market',exact=True).click();button('All Players').click();directory=p.get_by_role('region',name='World player directory');directory.get_by_role('searchbox',name='Search player').fill('Aaron Harris');button('Aaron Harris').click();dialog=p.get_by_role('dialog',name='Player profile');expect(dialog).to_be_visible();return dialog
 import_career(save,'Registered public evidence');d=profile();overall=d.locator('dt',has_text=re.compile('^Overall$')).locator('..').locator('dd');expect(overall).to_have_text(re.compile(r'^\d+–\d+ · \d+% estimate confidence$'));expect(d.locator('dt',has_text=re.compile('^Expected Peak$')).locator('..').locator('dd')).to_have_text('Unknown')
 out=Path(os.getenv('SCOUT_EVIDENCE_SCREENSHOT_DIR','/tmp/scout-evidence-previews'));out.mkdir(parents=True,exist_ok=True);p.screenshot(path=str(out/'aaron-public-profile.png'))
 button('Back to previous screen').click();button('Recruit players').click();p.get_by_label('Search players and clubs').fill('Aaron Harris');knowledge=p.get_by_role('region',name='Player knowledge');expect(knowledge).to_contain_text('Public profile');expect(knowledge).to_contain_text('Estimated overall');p.screenshot(path=str(out/'aaron-public-transfer.png'));button('Main menu').click();button('Load Game').click()
 save['careerHistory']['recruitmentReports']=[dict(playerId='ops-06-p5',focus=focus,author='Fixture scout '+str(i),season=1,gamesPlayed=0,bands=[],overallBand={'low':low,'high':high}) for i,(focus,low,high) in enumerate([('Spacing',25,30),('Creation',25,30),('Defence',90,95)])]
 import_career(save,'Contradictory scout evidence');d=profile();expect(d.locator('dt',has_text=re.compile('^Overall$')).locator('..').locator('dd')).to_have_text(re.compile(r'^25–95 · \d+% estimate confidence$'));p.screenshot(path=str(out/'aaron-disagreeing-reports.png'));button('Back to previous screen').click();button('Recruit players').click();p.get_by_label('Search players and clubs').fill('Aaron Harris');knowledge=p.get_by_role('region',name='Player knowledge');expect(knowledge).to_contain_text('Estimated overall 25–95');expect(knowledge).to_contain_text('Multiple observations');p.screenshot(path=str(out/'aaron-disagreeing-transfer.png'))
 assert not errors,errors;b.close();print('Public implicit recorded registration and contradictory observations displayed in real profile; potential remains hidden.')
