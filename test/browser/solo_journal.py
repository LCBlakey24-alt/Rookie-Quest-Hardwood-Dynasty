"""Follow a target, a real rematch and a shelf of career milestones across reloads."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1024}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def saved():
        return page.evaluate("""() => {
          const key = Object.keys(localStorage).find(k=>k.startsWith('hardwood-solo-v1:'));
          return JSON.parse(localStorage.getItem(key));
        }""")

    def reopen():
        page.reload()
        button('Solo Player Career').click()
        page.get_by_role('button', name=re.compile('Riley Hart')).click()

    journal = page.get_by_role('region', name='Career journal')
    milestones = page.get_by_role('list', name='Career milestones, latest first')
    def snapshot(name):
        if directory := os.getenv('JOURNAL_SCREENSHOTS'):
            page.evaluate('document.fonts.ready')
            journal.screenshot(path=Path(directory) / (name + '.png'))

    button('Solo Player Career').click()
    page.get_by_label('Player name').fill('Riley Hart')
    button('Headshot 3').click()
    button('Sign rookie contract').click()
    page.get_by_role('link', name='Career journal').click()
    expect(journal).to_be_focused()
    expect(journal).to_contain_text('Your first contract')
    snapshot('signing')
    button('Milestones').click()
    # Simulate another window saving the same career, then reopen and retry.
    page.evaluate("""() => {
      const key = Object.keys(localStorage).find(k=>k.startsWith('hardwood-solo-v1:'));
      const career = JSON.parse(localStorage.getItem(key));
      localStorage.setItem(key, JSON.stringify({...career, tracked: 'games'}));
    }""")
    button('Track assists').click()
    expect(journal).to_contain_text('Couldn’t save that change')
    assert saved()['tracked'] == 'games'
    reopen()
    button('Milestones').click()
    expect(button('Track games')).to_have_attribute('aria-pressed', 'true')
    button('Track assists').click()
    assert saved()['tracked'] == 'assists'
    button('Play to halftime').click()
    expect(milestones).to_have_count(0)
    reopen()
    expect(journal).to_contain_text('Halftime')
    button('Play second half').click()
    button('Milestones').click()
    expect(milestones).to_contain_text('Pro debut')
    expect(button('Track assists')).to_have_attribute('aria-pressed', 'true')
    button('Stories').click()
    for _ in range(13):
        button('Train & simulate fixture').click()
    before = saved()
    assert len(before['games']) == 14
    assert any(game.get('matchup') for game in before['games'])
    snapshot('stories')
    button('Rivals').click()
    opponent = journal.get_by_label('Opponent', exact=True)
    expect(opponent).to_have_count(1)
    for option in opponent.locator('option').all():
        opponent.select_option(value=option.get_attribute('value'))
        if journal.locator('.journal-series li').count() > 1:
            break
    assert journal.locator('.journal-series li').count() == 2
    snapshot('rivals')
    for tab in ['Rivals', 'Stories', 'Milestones']:
        button(tab).click()
        for width in [320, 390, 700, 1024, 1440]:
            page.set_viewport_size({'width': width, 'height': 980})
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (tab, width)
            if width == 390:
                snapshot('mobile-' + tab.lower())
    snapshot('milestones')
    expect(milestones).to_contain_text('10 career games')
    assert saved() == before
    reopen()
    assert saved() == before
    expect(journal.locator('progress')).to_have_attribute('value', str(sum(g['assists'] for g in before['games'])))
    assert not errors, errors
    browser.close()
    print('Career journal, halftime restore, tracked assists, replayed opponent, milestones and responsive layout pass')
