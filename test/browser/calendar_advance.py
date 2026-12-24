"""A real Bristol career skips the matches before a date, but not a board meeting."""
import os
from playwright.sync_api import expect, sync_playwright
from pathlib import Path

# Reuse the real persisted career reader without executing the board test suite.
scope = Path(__file__).with_name("board_directors.py").read_text().split("with sync_playwright() as pw:")[0]
exec(scope.replace("set_default_timeout(8000)", "set_default_timeout(40000)"))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page, context, errors = start(browser)
    book(page)
    button(page, 'Dashboard').click()
    advance = page.locator('details').filter(has=page.get_by_text('Advance calendar', exact=True))
    if not advance.evaluate("e => e.open"):
        advance.locator('summary').click()
    button(page, 'Advance one month').click()
    expect(advance).to_contain_text('Board meeting needs your attention')
    assert len(page.evaluate(READ)['results']) == 0
    button(page, 'Open board meeting').click()
    button(page, 'Cancel meeting').click()
    button(page, 'Dashboard').click()
    if not advance.evaluate("e => e.open"):
        advance.locator('summary').click()
    advance.locator('input[type=date]').fill('2026-10-01')
    button(page, 'Advance to date').click()
    expect(advance).to_contain_text('1 Oct 2026')
    expect(advance).to_contain_text('6 games simulated')
    page.wait_for_function("() => !document.body.innerText.includes('Saving career…')")
    played = page.evaluate(READ)['results']
    assert len(played) == 6, played
    assert len({(game['homeTeamId'], game['awayTeamId']) for game in played}) == 6
    page.reload()
    button(page, 'Continue').click()
    if not advance.evaluate("e => e.open"):
        advance.locator('summary').click()
    expect(advance).to_contain_text('1 Oct 2026')
    assert len(page.evaluate(READ)['results']) == 6
    assert not errors, errors
    context.close()
    print('Booked meeting stops month advance; date simulates 6 unique regular-season results; reload retains career date.')
