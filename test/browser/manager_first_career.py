"""Real manager-first career flow: reject invalid identity, preserve the draft
across clubs/leagues, show real offers, commit one welcome only on signing."""
import os
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
scope=Path(__file__).with_name('board_directors.py').read_text().split('with sync_playwright() as pw:')[0]
exec(scope)

def exercise(browser,w,h):
 page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.add_init_script("localStorage.setItem('hoop-dynasty-display-density','TV')")
 page.goto(URL)
 button(page,'New GM Career').click()
 expect(page.get_by_role('heading',name='Create your manager')).to_be_focused()
 expect(page.get_by_role('button',name='View club offer: Bristol Breakers')).to_have_count(0)
 confirm=button(page,'Confirm manager profile')
 page.get_by_label('Manager name').fill('')
 expect(confirm).to_be_disabled()
 page.get_by_label('Manager name').fill('Casey Brooks')
 page.get_by_label('Starting age').fill('30')
 page.get_by_label('Background').select_option('manager')
 expect(confirm).to_be_enabled()
 assert page.evaluate('document.scrollingElement.scrollHeight <= innerHeight+1')
 confirm.click()
 button(page,'View club offer: Bristol Breakers').click()
 expect(page.locator('.manager-profile-setup')).to_contain_text('Casey Brooks')
 expect(page.get_by_text('Opening arena fund',exact=True)).to_be_visible()
 tabs=page.get_by_role('navigation',name='Club offer sections')
 tabs.get_by_role('button',name='Budget',exact=True).click()
 expect(page.get_by_text('Transfer fee allocation',exact=True)).to_be_visible()
 expect(page.get_by_text('Scouting trip allowance',exact=True)).to_be_visible()
 assert page.evaluate('document.scrollingElement.scrollHeight <= innerHeight+1')
 tabs.get_by_role('button',name='Arena',exact=True).click()
 expect(page.locator('.offer-venue-preview img')).to_be_visible()
 assert page.evaluate('document.scrollingElement.scrollHeight <= innerHeight+1')
 button(page,'Back to clubs').click()
 button(page,'NABL · US & Canada').click()
 button(page,'View club offer: Boston Foundry').click()
 expect(page.locator('.manager-profile-setup')).to_contain_text('Casey Brooks')
 tabs.get_by_role('button',name='Budget',exact=True).click()
 expect(page.get_by_text('Transfer fee allocation',exact=True)).to_have_count(0)
 button(page,'Back to clubs').click()
 button(page,'BSBL · Great Britain').click()
 button(page,'View club offer: Bristol Breakers').click()
 expect(page.locator('.manager-profile-setup')).to_contain_text('Casey Brooks')
 page.get_by_label('Career name').fill('Casey club test')
 button(page,'Accept job').click()
 expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
 wait_save(page)
 saved=page.evaluate(READ);history=saved['careerHistory'];profile=history['managerProfile']
 assert profile['name']=='Casey Brooks' and profile['age']==30 and profile['background']=='manager'
 assert profile['base']=={'communication':3,'coaching':1,'negotiation':5}
 welcome=history['gmCommunications']['welcome']
 assert welcome['clubId']=='bristol-breakers' and welcome['managerName']=='Casey Brooks'
 assert len(welcome['players'])==3 and len(welcome['staff'])>0
 stories=history['worldSocial']['stories']
 announcements=[s for s in stories if s['id'].startswith('appointment:') and s['kind']=='official']
 assert len(announcements)==1 and 'Casey Brooks' in announcements[0]['body']
 assert len([s for s in stories if s['id'].startswith(announcements[0]['id']+':player:')])==2
 page.reload();button(page,'Continue').click();wait_save(page)
 restored=page.evaluate(READ)['careerHistory']
 assert restored['gmCommunications']['welcome']==welcome
 assert [s for s in restored['worldSocial']['stories'] if s['id'].startswith('appointment:') and s['kind']=='official']==announcements
 assert not errors,errors
 print(f'{w}x{h}: manager first, two league offers, real budget, one welcome/social announcement and cold resume passed.',flush=True)
 page.close()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for w,h in [(1280,720),(1920,1080)]:exercise(browser,w,h)
 browser.close()
