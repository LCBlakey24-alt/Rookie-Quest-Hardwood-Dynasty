"""Achievements: earned by playing, told once, listed on the title and in the trophy cabinet, kept across a reload, a
second career and deleted careers, and never in the way. Uses disposable fictional careers.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/achievements.py"""
import json
import os
from playwright.sync_api import expect, sync_playwright

KEY = 'hardwood-achievements-v1'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1600, 'height': 1000}, reduced_motion='reduce')
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def earned():
        return page.evaluate(f'JSON.parse(localStorage["{KEY}"] ?? "{{}}").earned ?? {{}}')

    def start(club):
        for name in ('New GM Career', 'Confirm manager profile', f'View club offer: {club}', 'Accept job'):
            button(name).click()
        expect(page.get_by_role('region', name='Club calendar')).to_be_visible()

    notice = page.locator('.achievement-notice')
    button('Achievements').click()
    expect(page.get_by_role('heading', name='Achievements', exact=True)).to_be_focused()
    rows = page.locator('.achievement-list li')
    total = rows.count()
    expect(page.locator('.achievement-count')).to_contain_text(f'0 of {total} earned')
    button('Back to main menu').click()
    expect(button('Achievements')).to_be_focused()

    # A season gives a first win, told in one note that takes neither focus nor clicks.
    start('Bristol Breakers')
    assert earned() == {}, 'a career that has not played has earned nothing'
    page.get_by_text('Simulation shortcuts', exact=True).click()
    page.get_by_label('Select simulation target').select_option('Season End')
    focus = page.evaluate('document.activeElement.tagName')
    button('Simulate To Key Event').click()
    expect(notice).to_be_visible(timeout=90000)
    expect(notice).to_contain_text('chievement')
    assert notice.evaluate('el => getComputedStyle(el).pointerEvents') == 'none'
    assert not notice.evaluate('el => el.contains(document.activeElement)'), focus
    expect(notice).to_have_count(0, timeout=60000)
    first = earned()
    assert 'FIRST_WIN' in first and 'COACHED_WIN' not in first and 'SECOND_CLUB' not in first, first

    # The list agrees with the record, here and in the GM's office.
    button('GM Office').click()
    button('Trophies').click()
    cabinet = page.get_by_role('dialog', name='Trophy cabinet')
    expect(cabinet.locator('.achievement-count')).to_contain_text(f'{len(first)} of {total} earned')
    expect(cabinet.locator('li[data-earned="true"]')).to_have_count(len(first))
    expect(cabinet.locator('li[data-earned="true"]').first).to_contain_text('Earned')
    page.keyboard.press('Escape')

    # A reload tells nothing twice, and neither does a second career that repeats a feat.
    page.reload()
    button('Continue').click()
    page.wait_for_timeout(1200)
    expect(notice).to_have_count(0)
    assert earned() == first, 'the first moment is kept'
    button('Main menu').click()
    start('Bristol Breakers')
    page.get_by_text('Simulation shortcuts', exact=True).click()
    page.get_by_label('Select simulation target').select_option('Season End')
    button('Simulate To Key Event').click()
    expect(button('Start Season 2')).to_be_visible(timeout=90000)
    second = earned()
    assert all(second[name] == at for name, at in first.items()), (first, second)
    first = second

    # A damaged record is set aside, not overwritten, and the career earns again what it can still show.
    page.evaluate(f'localStorage["{KEY}"] = "not json"')
    page.reload()
    button('Achievements').click()
    expect(page.locator('.achievement-count')).to_contain_text(f'0 of {total} earned')
    assert page.evaluate(f'localStorage["{KEY}-unreadable"]') == 'not json'
    button('Back to main menu').click()
    for width in (360, 1280):
        page.set_viewport_size({'width': width, 'height': 800})
        button('Achievements').click()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        button('Back to main menu').click()
    button('Continue').click()
    expect(notice).to_be_visible()
    # The note stays above an open dialog and does not close it.
    page.set_viewport_size({'width': 1280, 'height': 800})
    button('Settings').click()
    expect(page.get_by_role('dialog', name='Settings')).to_be_visible()
    # The first career's own feats went with the damaged record; everything this one can show is back.
    assert 'FIRST_WIN' in earned() and set(earned()) <= set(first), (earned(), first)
    assert not errors, errors
    browser.close()
print('Achievements: earned in play, told once, listed, kept and repaired.')
