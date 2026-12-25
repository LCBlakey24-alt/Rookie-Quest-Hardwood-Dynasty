"""Exercise both Bristol staff decisions from a new career through the second season."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def resume(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=30000)
    expect(page.locator('.save-status[role=alert]')).to_have_count(0)
    page.reload()
    button(page, 'Continue').click()
    expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible()


def play_first_season(page):
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'View club offer: Bristol Breakers').click()
    button(page, 'Accept job').click()
    button(page, 'Staff').click()
    button(page, 'Staff Recruitment').click()
    button(page, 'Hire Elin Morgan').click()
    expect(page.get_by_text('Elin Morgan joined as Physio.')).to_be_visible()
    resume(page)
    button(page, 'Staff').click()
    expect(button(page, 'Renew Elin Morgan')).to_be_visible()
    button(page, 'Dashboard').click()
    button(page, 'Quick Sim My Next Game').click()
    page.get_by_text('Simulation shortcuts', exact=True).click()
    button(page, 'Finish Regular Season').click()
    expect(button(page, 'Open Playoffs')).to_be_visible(timeout=120000)
    resume(page)
    button(page, 'Open Playoffs').click()
    for stage in ['Quarter-Finals', 'Semi-Finals', 'Final']:
        button(page, 'Simulate ' + stage).click()
    button(page, 'Summary').click()
    offseason = page.get_by_role('article', name='Offseason')
    expect(offseason).to_contain_text('Leaving without a renewal: Ruben Scott.')
    resume(page)


def review_deals(page, renew):
    button(page, 'Board & Finance').click()
    expect(page.get_by_role('article', name='Player payroll budget')).to_contain_text('Annual player budget: £')
    button(page, 'Contracts').click()
    player = page.locator('.box-score-row').filter(has=page.get_by_text('Ruben Scott', exact=True))
    player.get_by_role('button', name='Renew', exact=True).click()
    expect(player).to_contain_text('Agreed for next season:')
    button(page, 'Dashboard').click()
    button(page, 'Review staff deals').click()
    expect(page.get_by_text('Deals ending after Season 1:', exact=False)).to_contain_text('Elin Morgan')
    if renew:
        button(page, 'Renew Elin Morgan').click()
        page.get_by_label('Offered job', exact=True).select_option('Recruitment Scout')
        button(page, 'Submit staff offer').click()
        expect(button(page, 'Accept counteroffer and renew')).to_be_visible()
        resume(page)
        button(page, 'Staff').click()
        button(page, 'Accept counteroffer and renew').click()
        expect(page.get_by_text('Renewal signed:', exact=False)).to_contain_text('Recruitment Scout')


def play_second_season_opener(page, renew):
    dialogs = []

    def accept_rollover(dialog):
        dialogs.append(dialog.message)
        dialog.accept()

    page.once('dialog', accept_rollover)
    button(page, 'Summary').click()
    button(page, 'Start Season 2').click()
    calendar = page.get_by_role('region', name='Club calendar')
    expect(calendar).to_contain_text('Season 2', timeout=30000)
    assert len(dialogs) == 1 and ('Staff deals ending: Elin Morgan' in dialogs[0]) == (not renew), dialogs
    resume(page)
    expect(calendar).to_contain_text('Season 2')
    button(page, 'League').click()
    report = page.get_by_role('article', name='Rival offseason changes')
    expect(report).to_contain_text('Season 2 rival offseason')
    fields = report.locator('dd').all_text_contents()
    assert len(fields) == 5 and all(n.isdigit() for n in fields)
    assert int(fields[0]) + int(fields[1]) == int(re.search(r'(\d+) signings?', report.inner_text())[1])
    if os.getenv('SCREENSHOT_DIR'):
        report.screenshot(path=Path(os.environ['SCREENSHOT_DIR']) / 'market.png')
    button(page, 'Staff').click()
    if renew:
        elin = page.locator('.staff-card').filter(has=button(page, 'Release Elin Morgan'))
        expect(elin).to_contain_text('Recruitment Scout')
        expect(elin).to_contain_text('Season 2 through Season 3')
    else:
        expect(button(page, 'Release Elin Morgan')).to_have_count(0)
        button(page, 'Staff Recruitment').click()
        button(page, 'Hire Malik Barnes').click()
        expect(page.get_by_text('Malik Barnes joined as Recruitment Scout.')).to_be_visible()
        resume(page)
        button(page, 'Staff').click()
        expect(button(page, 'Release Malik Barnes')).to_be_visible()

    button(page, 'Summary').click()
    page.locator('summary').filter(has_text=re.compile(r'Season 1 .*Bristol Breakers .*BSBL .*won the title')).click()
    expect(page.get_by_text('Regular-season scores (132)', exact=True)).to_be_visible()
    expect(page.get_by_text('Playoff scores (7)', exact=True)).to_be_visible()
    book = page.locator('.club-record-book')
    book.locator('summary').click()
    expect(book.get_by_role('combobox').locator('option')).to_have_count(11)
    expect(book.locator('.story-match').first).to_contain_text('S1')
    if os.getenv('SCREENSHOT_DIR'):
        book.screenshot(path=Path(os.environ['SCREENSHOT_DIR']) / 'season-book.png')
    book.get_by_role('button', name='Milestones').click()
    expect(book).to_contain_text('First win')
    if os.getenv('SCREENSHOT_DIR'):
        book.screenshot(path=Path(os.environ['SCREENSHOT_DIR']) / 'history.png')
    button(page, 'Roster').click()
    expect(button(page, 'Ruben Scott')).to_be_visible()
    button(page, 'Dashboard').click()
    button(page, 'Quick Sim My Next Game').click()
    button(page, 'Results').click()
    score = page.get_by_role('region', name='Final score', exact=True)
    expect(score).to_contain_text('Bristol Breakers', ignore_case=True)
    result = score.inner_text()
    resume(page)
    button(page, 'Results').click()
    assert score.inner_text() == result, 'The Season 2 opener changed on reload.'


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    for renew in (False, True):
        page = browser.new_page(viewport={'width': 1280, 'height': 720})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        # Pin the opening simulation seed so both decisions face the same board review.
        page.add_init_script("""
            const randomValues = crypto.getRandomValues.bind(crypto);
            crypto.getRandomValues = values => values instanceof Uint32Array && values.length === 1
                ? values.fill(17) : randomValues(values);
        """)
        page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173/'))
        play_first_season(page)
        review_deals(page, renew)
        play_second_season_opener(page, renew)
        assert not errors, errors
        print('Bristol Season 2 opener and archives reloaded after ' +
              ('Elin’s renewal and role change.' if renew else 'Elin’s expiry and Malik’s appointment.'), flush=True)
        page.context.close()
    browser.close()
