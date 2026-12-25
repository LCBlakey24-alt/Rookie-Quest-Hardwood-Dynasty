"""Disposable local career: real camera proposal, signed fitting and new home replay angle."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

scope=Path(__file__).with_name("board_directors.py").read_text().split("with sync_playwright() as pw:")[0]
exec(scope.replace('set_default_timeout(8000)', 'set_default_timeout(45000)'))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
    page,context,errors=start(browser)
    click=lambda label:button(page,label).click()
    def office():
        if not button(page,'Arena Management').is_visible():
            click('Club')
        click('Arena Management')
        page.locator('.venue-shop nav button',has_text='Broadcast cameras').click()
        return page.get_by_label('Broadcast equipment')
    def dashboard():
        if not button(page,'Dashboard').is_visible():
            click('Front Office')
        click('Dashboard')
    def arena():
        wait_save(page)
        return page.evaluate(READ)['careerHistory']['arenas']['bristol-breakers']
    panel=office()
    expect(panel).to_contain_text('Installed replay angles: Main sideline wide')
    page.get_by_label('Explore installation level').select_option('9')
    expect(panel).to_contain_text('This venue cannot support that rig')
    expect(panel.get_by_role('button',name='Requires major arena')).to_be_disabled()
    page.get_by_label('Explore installation level').select_option('2')
    click('Request board approval · £5,400')
    expect(panel).to_have_attribute('data-camera-project','review')
    assert arena()['levels']['cameras']==1
    for _ in range(4):
        dashboard()
        click('Quick Sim My Next Game')
        panel=office()
        if button(page,'Sign camera installation · £5,400').is_visible():break
    expect(panel).to_have_attribute('data-camera-project','approved')
    before=arena()['balance']
    click('Sign camera installation · £5,400')
    expect(panel).to_have_attribute('data-camera-project','installing')
    signed=arena()
    assert signed['balance']==before-5400 and signed['levels']['cameras']==1
    until=signed['cameraProject']['deadline']
    page.reload()
    click('Continue')
    panel=office()
    expect(panel).to_have_attribute('data-camera-project','installing')
    for _ in range(4):
        dashboard()
        click('Quick Sim My Next Game')
        panel=office()
        if panel.get_attribute('data-camera-project')=='none': break
    expect(panel).to_contain_text('Main sideline wide, Baseline corner')
    expect(panel).to_have_attribute('data-camera-project','none')
    assert until>0
    # Find the next managed home fixture. The purchase date is resolved
    # from the arena clock and the live presentation captures that home venue.
    for _ in range(8):
        dashboard()
        home=page.locator('.gm-fixture-club').filter(has=page.get_by_text('Home',exact=True))
        if home.count() and 'Bristol' in home.locator('.club-wordmark').text_content():break
        click('Quick Sim My Next Game')
    else:raise AssertionError('No managed home fixture found')
    click('Coach Live')
    click('Tip Off')
    expect(button(page,'Instant replay')).to_be_enabled(timeout=90000)
    click('Instant replay')
    replay=page.get_by_role('dialog',name='Match replay')
    expect(replay).to_be_visible()
    camera=replay.get_by_label('Court camera')
    expect(camera.locator('option[value=corner]')).to_have_count(1)
    camera.select_option('corner')
    expect(replay.locator('.court-broadcast')).to_have_attribute('data-camera','corner')
    click('Back to match')
    assert not errors,errors
    print('Camera board review, fictional payment, fitting date and newly available home replay angle passed.')
    browser.close()
