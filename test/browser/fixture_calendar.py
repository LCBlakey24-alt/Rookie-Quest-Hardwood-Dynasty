"""Browser check. Run against a built game with GAME_URL and Playwright Chromium."""
import os
import re
from datetime import date
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8787')

def button(page, label):
    return page.get_by_role('button', name=label, exact=True)

def dated_schedule(page):
    button(page, 'Full schedule').click()
    dates = page.locator('.round-header time').evaluate_all(
        "(items) => items.map(item => item.dateTime)"
    )
    assert dates and dates == sorted(set(dates))
    jump = button(page, 'Jump to next fixture')
    jump.click()
    expect(page.get_by_role('region', name=re.compile('^Next fixture · Round'))).to_be_focused()
    return dates

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    for league, timezone in [('BSBL', 'America/Los_Angeles'), ('JPL', 'Asia/Tokyo'), ('NABL', 'Europe/London')]:
        context = browser.new_context(viewport={'width': 1280, 'height': 720}, timezone_id=timezone)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
        page.get_by_role('button', name=re.compile(f'^{league} ·')).click()
        page.get_by_role('button', name=re.compile('^View club offer:')).first.click()
        button(page, 'Accept job').click()
        calendar = page.get_by_role('region', name='Club calendar')
        fixture_date = calendar.locator('.gm-calendar-fixture-date time').get_attribute('datetime')
        date.fromisoformat(fixture_date)
        if league == 'BSBL':
            assert fixture_date == '2026-09-27'
            today = calendar.locator('[aria-current=date] time')
            assert today.get_attribute('datetime') == '2026-09-21'
            button(page, 'Advance One Day').click()
            expect(today).to_have_attribute('datetime', '2026-09-22')
        else:
            expect(calendar.locator('.gm-calendar-days time')).to_have_count(1)
            expect(calendar).to_contain_text('Prep slot 1')
        dates = dated_schedule(page)
        assert dates[0] == fixture_date
        if league in ('NABL', 'JPL'):
            expect(page.get_by_text('Back-to-back', exact=False).first).to_be_visible()
        button(page, 'Dashboard').click()
        button(page, 'Quick Sim My Next Game').click()
        next_fixture = calendar.locator('.gm-calendar-fixture-date time')
        expect(next_fixture).to_have_attribute('datetime', dates[1])
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
        page.reload()
        button(page, 'Continue').click()
        expect(next_fixture).to_have_attribute('datetime', dates[1])
        assert not errors, errors
        context.close()
        print(f'{league}: match date agreed with Schedule; next date and result persisted after reload', flush=True)
    browser.close()
