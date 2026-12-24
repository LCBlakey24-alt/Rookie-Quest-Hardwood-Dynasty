"""A new court is bare boards and lines. Each court level unlocks designs, the GM paints one, and it is on the floor in the
arena office, on the 2D court and in the 3D hall, also after a cold reload. Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/court_design.py"""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
SHOTS = os.getenv('COURT_SCREENSHOTS')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 960})
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    button = lambda name, within=page: within.get_by_role('button', name=name, exact=True)
    menu = page.get_by_role('navigation', name='Main navigation')
    office = page.get_by_role('region', name='Arena operations')
    designer = page.get_by_role('region', name='Design your court')
    floor = office.locator('.venue-floor [data-floor]')
    part = lambda name: designer.get_by_role('combobox', name=name, exact=True)
    parts = lambda within: within.first.get_attribute('data-design').split()
    shot = lambda name, what=page: SHOTS and what.screenshot(path=f'{SHOTS}/{name}.png')

    def explore(level):
        office.get_by_label('Explore installation level').select_option(str(level))

    def open_court(level):
        button('Board & Finance', menu).click()
        page.locator('.venue-shop nav button', has_text='Court').click()
        expect(designer).to_be_visible()
        explore(level)

    for name in ('New GM Career', 'View club offer: Bristol Breakers', 'Accept job'):
        button(name).click()

    # Level 1: no paint, no badge, no names, and nothing to choose yet. Each part says which level opens it.
    open_court(1)
    assert set(parts(floor)) <= {'strip', 'maple', 'bare', 'none'}, parts(floor)
    expect(floor.locator('image, text')).to_have_count(0)
    expect(designer).to_contain_text('Your court is level 1 of 10. Level 2 unlocks: paint for the key')
    for name, level in (('Key', 2), ('Surround', 3), ('Wood', 5), ('Club figure', 6), ('Boards', 7), ('Large figures', 9)):
        expect(part(name)).to_be_disabled()
        expect(part(name)).to_contain_text(f'Unlocks at level {level}')
    shot('level-1', office)

    # Levels cost money and open designs. Level 3 is as far as a sports hall goes.
    explore(3)
    page.get_by_role('button', name=re.compile('^Install for £')).click()
    expect(designer).to_contain_text('Your court is level 3 of 10')
    expect(part('Wood')).to_be_disabled()
    expect(part('Key')).to_be_enabled()
    expect(part('Key').locator('option[value=bars]')).to_have_attribute('disabled', '')
    expect(part('Key').locator('option[value=bars]')).to_have_text('Stripes · Level 4')
    club = parts(floor)
    expect(button('Court painted', designer)).to_be_disabled()

    # A choice is only looked at until it is painted.
    pick = 'night' if 'night' not in club else 'deep'
    part('Surround').select_option(pick)
    part('Key').select_option('bare')
    assert pick in parts(floor), parts(floor)
    expect(designer.get_by_role('status')).to_have_text('Not painted yet.')
    button('Dashboard', menu).click()
    open_court(3)
    assert parts(floor) == club, 'nothing was painted'
    part('Surround').select_option(pick)
    part('Key').select_option('bare')
    button('Paint the court', designer).click()
    expect(button('Court painted', designer)).to_be_disabled()
    painted = parts(floor)
    shot('painted', office)

    # A cold reload keeps it.
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    open_court(3)
    assert parts(floor) == painted, (parts(floor), painted)

    # The club's own design is one press away. Nothing is painted until the GM says so.
    button('Club design', designer).click()
    assert parts(floor) == club
    expect(button('Paint the court', designer)).to_be_enabled()

    # The next home match is played on it, flat and in 3D.
    button('Dashboard', menu).click()
    for _ in range(8):
        home = page.locator('.gm-fixture-club').filter(has=page.get_by_text('Home', exact=True))
        if 'Bristol' in home.locator('.club-wordmark').text_content():
            break
        button('Quick Sim My Next Game').click()
        button('Dashboard', menu).click()
    else:
        raise AssertionError('Managed home game missing')
    button('Coach Live').click()
    court = page.locator('.court-panel .court-stage')
    drawn = court.locator('[data-floor]')
    expect(drawn.first).to_be_attached()
    assert parts(drawn) == painted, (parts(drawn), painted)
    page.locator('.match-view').get_by_role('button', name='3D match').click()
    expect(court).to_have_attribute('data-dimension', '3d', timeout=60000)
    page.wait_for_timeout(1500)
    shot('hall', court)

    assert not errors, errors
    browser.close()
print('PASS court design: bare at level 1, unlocked by level, painted, saved and played on')
