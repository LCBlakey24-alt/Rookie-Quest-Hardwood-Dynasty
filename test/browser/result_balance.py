"""Check local, aggregate game balance against actual settled league and playoff data."""
import json,os,re
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
scope=Path(__file__).with_name('board_directors.py').read_text().split('with sync_playwright() as pw:')[0]
exec(scope.replace('set_default_timeout(8000)','set_default_timeout(45000)'))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    page, context, errors=start(browser)
    nav=page.get_by_role('navigation',name='Main navigation')
    def route(label):
        toggle=nav.get_by_role('button',name='Competition',exact=True)
        if toggle.get_attribute('aria-expanded')=='false': toggle.click()
        nav.get_by_role('button',name=label,exact=True).click()
    def show_balance():
        route('Analytics')
        page.get_by_role('navigation',name='Analytics pages').get_by_role('button',name='Result balance',exact=True).click()
        return page.get_by_role('article',name='Result balance')
    panel=show_balance()
    row=lambda label:panel.get_by_role('row',name=re.compile('^'+label))
    expect(row('Settled games').get_by_role('cell').nth(0)).to_have_text('0')
    expect(row('Settled games').get_by_role('cell').nth(1)).to_have_text('0')
    # No external credentials/data. A disposable local career generates the game history.
    dashboard=nav.get_by_role('button',name='Front office',exact=True)
    if dashboard.get_attribute('aria-expanded')=='false': dashboard.click()
    nav.get_by_role('button',name='Dashboard',exact=True).click()
    page.get_by_text('Simulation shortcuts',exact=True).click()
    button(page,'Finish Regular Season').click()
    route('Playoffs')
    sim=page.locator('.playoffs-screen').get_by_role('button',name=re.compile(r'^Simulate '))
    expect(sim).to_be_visible(timeout=90000)
    sim.click()
    page.wait_for_function(f'async()=>((await ({READ})()).playoffResults||[]).length>=4',timeout=90000)
    save=page.evaluate(READ)
    panel=show_balance()
    count=row('Settled games').get_by_role('cell')
    expect(count.nth(0)).to_have_text(str(len(save['results'])))
    expect(count.nth(1)).to_have_text(str(len(save['playoffResults'])))
    with page.expect_download() as download:
        panel.get_by_role('button',name='Export local counts').click()
    data=json.loads(Path(download.value.path()).read_text())
    assert data['regular']['games']==len(save['results'])
    assert data['postseason']['games']==len(save['playoffResults'])
    assert 'bristol-breakers' not in json.dumps(data)
    tabs=page.get_by_role('navigation',name='Analytics pages')
    for label,heading in [('Profile','Season profile'),('Four factors','Shooting, turnovers, rebounds and free throws'),('Player impact','Points created and conceded'),('Shooting','Season shot profile')]:
        tabs.get_by_role('button',name=label,exact=True).click()
        expect(page.get_by_role('heading',name=heading,exact=True)).to_be_visible()
    assert not errors,errors
    print('Result balance: regular/playoff totals match settled saves, private aggregate export and existing analytics tabs passed.',flush=True)
    context.close();browser.close()
