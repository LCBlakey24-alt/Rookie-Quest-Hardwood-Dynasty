"""Continue must display the saved matchup, never a projected score or the next opponent during a match."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def check(browser, live):
    page = browser.new_page(viewport={'width': 1440, 'height': 950}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def snapshot(name):
        if path := os.getenv('SCREENSHOT_DIR'):
            page.evaluate('document.fonts.ready')
            page.screenshot(path=str(Path(path, name + '.png')))

    button('New GM Career').click(); button('Confirm manager profile').click()
    if live:
        button('NABL · US & Canada').click()
    club = 'Orlando Comets' if live else 'Bristol Breakers'
    button('View club offer: ' + club).click()
    button('Accept job').click()
    expect(button('Coach Live')).to_be_visible()
    fixture_day = page.locator('.pairing-details time').inner_text().split(',')[1].strip().rsplit(' ', 1)[0]
    page.mouse.move(0, 0)
    snapshot('orlando-home' if live else 'bristol-home')
    button('Main menu').click()
    detail = page.locator('.hd-resume-detail')
    expect(detail).to_contain_text(fixture_day)
    button('Continue').click()
    button('Coach Live' if live else 'Sim to Half-Time').click()
    if live:
        for _ in range(3):
            button('Play Next Minute').click()
    scores = page.locator('.broadcast-team > strong')
    expect(scores).to_have_count(2)
    saved = scores.all_text_contents()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    expect(detail).to_contain_text('Q1' if live else 'Half-time')
    expect(detail).to_contain_text('–'.join(saved))
    snapshot('resume-live' if live else 'resume-half')
    button('Continue').click()
    expect(scores).to_have_text(saved)
    assert not errors, errors
    print(club, 'paused match and cold reload agree', saved, flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    check(browser, False)
    check(browser, True)
    browser.close()
