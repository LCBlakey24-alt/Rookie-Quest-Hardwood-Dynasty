"""Check player and shirt identity through pre-game rotation, live substitution and reload."""
import os
from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def nav(page, name):
    expect(page.locator('.gm-club-header')).to_be_visible()
    menu = button(page, 'Career menu')
    if menu.is_visible():
        menu.click()
    page.get_by_role('navigation', name='Main navigation').get_by_role('button', name=name, exact=True).click()


def exercise(browser, club, league, size, density, side, text_size=100):
    page = browser.new_page(viewport={'width': size[0], 'height': size[1]}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))
    button(page, 'Settings').click()
    # Motion has a Standard choice too, so name the group.
    page.get_by_role('group', name='Interface layout').get_by_role('button', name=density, exact=True).click()
    page.get_by_role('combobox', name='Text size', exact=True).select_option(str(text_size))
    button(page, 'Back to main menu').click()
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    change_league = button(page, 'Change league')
    if change_league.is_visible():
        change_league.click()
    button(page, league).click()
    button(page, f'View club offer: {club}').click()
    strips = page.get_by_role('region', name='Club offer').locator('.club-kits figure').evaluate_all(
        '(figures) => Object.fromEntries(figures.map(f => [f.querySelector("figcaption strong").textContent, f.dataset.kitBody]))')
    assert strips['Home'] != strips['Away'], strips
    button(page, 'Accept job').click()
    nav(page, 'Tactics')
    page.get_by_role('button',name='Manual minutes',exact=True).click()
    rotation = page.locator('.rotation-manager-table')
    rows = rotation.locator('.roster-row:not(.roster-row-header)')
    expect(rows.first).to_be_visible()
    identities = rows.evaluate_all("""rows => Object.fromEntries(rows.map(r => {
      const art = r.querySelector('.player-portrait');
      return [r.querySelector('.rotation-player-id strong').textContent, art.dataset.faceRecipe + '/' + art.dataset.faceDetail];
    }))""")
    assert len(identities) == rows.count()
    home_colours = {art.get_attribute('data-kit-body').lower() for art in rotation.locator('.player-portrait').all()}
    assert home_colours == {strips['Home'].lower()}, (home_colours, strips)
    bench = rows.filter(has=page.get_by_role('button', pressed=False)).first
    new_starter = bench.locator('.rotation-player-id strong').inner_text()
    bench.get_by_role('button').press('Enter')
    expect(button(page, f'Starter · {new_starter}')).to_have_attribute('aria-pressed', 'true')
    assert rotation.get_by_role('button', pressed=True).count() == 5
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')

    nav(page, 'Dashboard')
    for _ in range(8):
        team = page.locator('.gm-fixture-club').filter(has=page.get_by_text(side, exact=True))
        if ' '.join(team.locator('.club-wordmark').text_content().split()) == club:
            break
        button(page, 'Quick Sim My Next Game').click()
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
        nav(page, 'Dashboard')
    else:
        raise AssertionError(f'No {side} fixture for {club}')
    button(page, 'Coach Live').click()
    # TV remote arrows share spatial focus with the pad. Tab follows the keyboard order.
    lineup_link = page.get_by_role('link', name='lineup', exact=True)
    lineup_link.focus()
    lineup_link.press('Enter')
    page.keyboard.press('ArrowDown' if density == 'TV' else 'Tab')
    slots = page.locator('.live-five-slot')
    expect(slots).to_have_count(5)
    field = slots.first.get_by_role('combobox')
    expect(field).to_be_focused()

    def check_slot(row):
        choice = row.locator('option:checked').inner_text().strip()
        name = choice.split(' · ')[0]
        art = row.locator('.player-portrait')
        assert art.get_attribute('data-face-recipe') + '/' + art.get_attribute('data-face-detail') == identities[name]
        assert art.get_attribute('data-kit-body').lower() == strips[side].lower(), (side, strips)
        assert art.get_attribute('aria-hidden') == 'true'

    for slot in slots.all():
        check_slot(slot)
    old_id = field.input_value()
    bench_choice = field.locator('option:enabled:not(:checked)').first
    assert ' · Bench' in bench_choice.inner_text()
    next_id = bench_choice.get_attribute('value')
    field.select_option(next_id)
    expect(field).to_be_focused()
    check_slot(slots.first)
    assert ' · Bench' in field.locator(f'option[value="{old_id}"]').inner_text()
    assert len({slot.get_by_role('combobox').input_value() for slot in slots.all()}) == 5
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button(page, 'Continue').click()
    expect(field).to_have_value(next_id)
    check_slot(slots.first)
    expect(button(page, 'Use Auto-Rotation')).to_be_enabled()
    button(page, 'Use Auto-Rotation').click()
    expect(button(page, 'Use Auto-Rotation')).to_be_disabled()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    assert not errors, errors
    print(f'{club} {side}, {size}, {text_size}%: rotation, faces, substitution, match shirt and reload passed.', flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    exercise(browser, 'Bristol Breakers', 'BSBL · Great Britain', (1920,1080), 'TV', 'Home')
    exercise(browser, 'Orlando Comets', 'NABL · US & Canada', (1280,720), 'Standard', 'Away')
    exercise(browser, 'Bristol Breakers', 'BSBL · Great Britain', (390,844), 'Compact', 'Away', 150)
    browser.close()
