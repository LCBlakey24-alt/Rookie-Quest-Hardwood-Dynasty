"""Disposable career: actual fixture slots drive visible arena date across playoffs/reload."""
from datetime import date,timedelta
import os,re
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
scope=Path(__file__).with_name('board_directors.py').read_text().split('with sync_playwright() as pw:')[0]
exec(scope.replace('set_default_timeout(8000)','set_default_timeout(45000)'))

def date_label(day):
    d=date(1970,1,1)+timedelta(days=day)
    return f'{d.day} {d.strftime("%b %Y")}'

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    page,context,errors=start(browser)
    click=lambda name:button(page,name).click()
    def read_after(n):
        page.wait_for_function(f'async()=>((await ({READ})()).playoffResults||[]).length>={n}',timeout=90000)
        wait_save(page)
        return page.evaluate(READ)
    nav=page.get_by_role('navigation',name='Main navigation')
    def route(group, label):
        toggle=nav.get_by_role('button',name=group,exact=True)
        expect(toggle).to_be_visible()
        if toggle.get_attribute('aria-expanded')=='false': toggle.click()
        expect(toggle).to_have_attribute('aria-expanded','true')
        target=nav.get_by_role('button',name=label,exact=True)
        expect(target).to_be_visible();target.click()
    def show_arena():
        route('Club','Arena Management');click('Arena development')
        return page.get_by_role('region',name='Arena development')
    # Simulate all real regular games before the bracket. No player identity or actual user account is used.
    page.get_by_text('Simulation shortcuts',exact=True).click()
    click('Finish Regular Season')
    route('Competition','Playoffs')
    sim=page.locator('.playoffs-screen').get_by_role('button',name=re.compile(r'^Simulate '))
    expect(sim).to_be_visible(timeout=90000)
    sim.click()
    save=read_after(4)
    days=[g['postseasonCondition']['day'] for g in save['playoffResults']]
    assert len(days)==4 and len(set(days))==1,days
    qf_day=max(days)
    expect(show_arena()).to_contain_text(date_label(qf_day))
    page.reload();click('Continue')
    expect(show_arena()).to_contain_text(date_label(qf_day))
    route('Competition','Playoffs');sim.click();save=read_after(6)
    semi_day=max(g['postseasonCondition']['day'] for g in save['playoffResults'])
    assert semi_day==qf_day+7,(qf_day,semi_day)
    expect(show_arena()).to_contain_text(date_label(semi_day))
    route('Competition','Playoffs');sim.click();save=read_after(7)
    final_day=max(g['postseasonCondition']['day'] for g in save['playoffResults'])
    assert final_day==semi_day+7
    # The next editable offseason block starts after the final (35-day rest in this weekly league).
    expect(show_arena()).to_contain_text(date_label(final_day+35))
    assert not errors,errors
    context.close();browser.close()
    print('Bristol full season: arena clock follows quarterfinal and semifinal slots, reload preserves date, offseason follows final.',flush=True)
