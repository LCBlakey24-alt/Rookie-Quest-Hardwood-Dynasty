"""Disposable imported career: a deliberately affordable elite US-club target still declines a lower-league move."""
import json,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
URL=os.getenv('GAME_URL','http://127.0.0.1:4238')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':720},accept_downloads=True,reduced_motion='reduce');p.set_default_timeout(60000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 button=lambda n:p.get_by_role('button',name=n,exact=True)
 p.goto(URL);button('New GM Career').click(); button('Confirm manager profile').click();button('View club offer: Bristol Breakers').click();p.get_by_label('Career name').fill('Ambition baseline');button('Accept job').click()
 expect(p.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
 button('Main menu').click();button('Load Game').click()
 with p.expect_download() as d:button('Export Ambition baseline').click()
 save=json.loads(Path(d.value.path()).read_text())
 # All data below exists solely in this clean synthetic browser save. Preserve distinct IDs and a legal seller roster.
 roster=[]
 for i,original in enumerate(save['selectedTeamState']['roster']):
  player={**original,'id':f'ambition-test-stock-{i}','name':f'Fixture Teammate {i}'}
  roster.append(player)
 roster[1]={**roster[1],'id':'nabl-nyk-p2','name':'Elite Fixture Target','age':26,'overall':88,'potential':93,'role':'Starter',
            'contract':{'annualWage':50000,'yearsRemaining':2,'status':'Secure','promisedMinutes':24}}
 save['careerHistory']['rivalRosters']={'nabl-nyk':roster}
 save['careerHistory']['replacementWageLimit']=3000000
 p.get_by_label('Import a save file').set_input_files({'name':'ambition-test.json','mimeType':'application/json','buffer':json.dumps(save).encode()})
 p.get_by_label('Career name').fill('Ambition test');button('Import and continue').click()
 expect(p.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_visible()
 p.get_by_role('navigation',name='Main navigation').get_by_role('button',name='Transfer market',exact=True).click()
 market=p.locator('.market-page')
 market.get_by_label('Search players and clubs').fill('Elite Fixture Target')
 expect(market.get_by_text('League reputation: 94/100 → 59/100.',exact=False)).to_be_visible()
 market.get_by_label('Promised minutes').select_option('28')
 send=market.get_by_role('button',name='Send offer',exact=True)
 expect(send).to_be_enabled()
 send.click()
 expect(market.locator('.ts-bids')).to_contain_text('Declined')
 expect(market.locator('.ts-bids')).to_contain_text('stronger league',ignore_case=True)
 assert not errors,errors
 print('Actual transfer UI exposed league prestige and rejected an affordable 88 OVR high-ego star despite 28 minutes.')
 b.close()
