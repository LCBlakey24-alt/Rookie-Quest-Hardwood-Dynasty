"""A venue purchase changes capacity, not the same fixture's high-price fan demand."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
scope = Path(__file__).with_name("board_directors.py").read_text().split("with sync_playwright() as pw:")[0]
exec(scope.replace('set_default_timeout(8000)', 'set_default_timeout(45000)'))
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox','--disable-dev-shm-usage'])
    page,context,errors=start(browser)
    click=lambda label: button(page,label).click()
    finances=page.get_by_role('article',name='Matchday finances')
    def snapshot():
        row=finances.get_by_role('listitem').filter(has_text='£26 per ticket')
        text=row.inner_text()
        seats=int(re.search(r'([\d,]+) seats · Current price',finances.inner_text())[1].replace(',',''))
        attendance=int(re.search(r'Expected attendance: ([\d,]+)',text)[1].replace(',',''))
        net=int(re.search(r'Estimated net: £([\d,]+)',text)[1].replace(',',''))
        match=finances.get_by_role('heading',name=re.compile('Next home game')).inner_text()
        return (seats,attendance,net,match)
    click('Board & Finance')
    expect(finances).to_contain_text('Extra seats alone do not create demand.')
    before=snapshot()
    click('Arena Management')
    page.get_by_role('button',name=re.compile('^Seating')).click()
    page.get_by_label('Explore installation level').select_option('2')
    click('Install for £9,000')
    click('Board & Finance')
    after=snapshot()
    assert before[3]==after[3]
    assert after[0]>before[0]
    assert after[1]==before[1]
    assert after[2]<before[2]
    wait_save(page)
    page.reload()
    click('Continue')
    click('Board & Finance')
    assert snapshot()==after
    assert not errors,errors
    browser.close()
    print(f'Same-price attendance {before[1]} unchanged with {before[0]} → {after[0]} seats; net forecast {before[2]} → {after[2]}, reload passed.')
