"""New fictional identity, actual game XP, allocatable skills, and cold-save reload."""
import os,re
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
scope=Path(__file__).with_name('board_directors.py').read_text().split('with sync_playwright() as pw:')[0]
exec(scope)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce')
    page.add_init_script("localStorage.setItem('hoop-dynasty-display-density','Compact')")
    page.set_default_timeout(45000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(URL)
    for label in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers'):button(page,label).click()
    button(page,'Edit manager identity').click()
    setup=page.get_by_role('dialog',name='Create manager profile')
    setup.get_by_label('Manager name').fill('Coach Lane')
    setup.get_by_label('Starting age').fill('31')
    setup.get_by_label('Background').select_option('custom')
    setup.get_by_role('button',name='Remove Communication starting point').click()
    expect(button(page,'Confirm manager profile')).to_be_disabled()
    setup.get_by_role('button',name='Add Coaching starting point').click()
    button(page,'Confirm manager profile').click()
    expect(setup).not_to_be_visible()
    button(page,'Accept job').click()
    wait_save(page)
    initial=page.evaluate(READ)['careerHistory']['managerProfile']
    assert initial['name']=='Coach Lane' and initial['age']==31 and initial['background']=='custom'
    assert initial['base']=={'communication':2,'coaching':4,'negotiation':3}
    assert initial['experience']==0
    nav=page.get_by_role('navigation',name='Main navigation')
    nav.get_by_role('button',name='GM Office',exact=True).click()
    page.get_by_role('button',name=re.compile(r'^GM profile')).click()
    panel=page.get_by_role('dialog',name='GM career profile')
    expect(panel).to_contain_text('Coach Lane')
    expect(panel.get_by_role('button',name='Improve Communication')).to_be_disabled()
    panel.get_by_role('button',name='Close').click()
    nav.get_by_role('button',name='Dashboard',exact=True).click()
    page.get_by_text('Simulation shortcuts',exact=True).click()
    button(page,'Finish Regular Season').click()
    page.wait_for_function(f"async()=>((await ({READ})()).careerHistory.managerProfile.experience)>=88",timeout=90000)
    wait_save(page)
    saved=page.evaluate(READ)
    managed=[g for g in saved['results'] if 'bristol-breakers' in (g['homeTeamId'],g['awayTeamId'])]
    xp=4*len(managed)+2*sum(g['winnerTeamId']=='bristol-breakers' for g in managed)
    assert len(managed)==22 and saved['careerHistory']['managerProfile']['experience']==xp,(len(managed),xp)
    nav.get_by_role('button',name='GM Office',exact=True).click()
    page.get_by_role('button',name=re.compile(r'^GM profile')).click()
    expect(panel).to_contain_text(str(xp)+' XP')
    panel.get_by_role('button',name='Improve Communication').click()
    expect(panel).to_contain_text('Communication')
    page.wait_for_function(f"async()=>((await ({READ})()).careerHistory.managerProfile.growth.communication)===1",timeout=45000)
    panel.get_by_role('button',name='Close').click()
    page.reload()
    button(page,'Continue').click()
    nav.get_by_role('button',name='GM Office',exact=True).click()
    page.get_by_role('button',name=re.compile(r'^GM profile')).click()
    restored=page.evaluate(READ)['careerHistory']['managerProfile']
    assert restored['name']=='Coach Lane' and restored['growth']['communication']==1 and restored['experience']==xp
    expect(panel).to_contain_text(str(xp)+' XP')
    assert not errors,errors
    print('Manager profile: custom point budget, fictional identity, actual season XP, allocation and cold resume passed.',flush=True)
    browser.close()
