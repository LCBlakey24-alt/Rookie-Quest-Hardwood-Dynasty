"""Check locker room metrics against completed games and confirm switching stats leaves a save untouched."""
import os
import re

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 960}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def player_save():
        return page.evaluate("""() => {
          const key = Object.keys(localStorage).find(k => k.startsWith('hardwood-solo-v1:'));
          return JSON.parse(localStorage.getItem(key));
        }""")

    button('Solo Player Career').click()
    page.get_by_label('Player name').fill('Jules Rowan')
    page.get_by_label('Jersey number').fill('37')
    page.get_by_label('Position', exact=True).select_option('SF')
    button('Headshot 5').click()
    page.get_by_label('Club', exact=True).select_option(label='London Lionsgate')
    button('Sign rookie contract').click()
    expect(page.get_by_label('Opening fixtures').locator('li')).to_have_count(5)
    development = page.get_by_role('link', name='Open player development')
    expect(development).to_contain_text('100 XP to level 2')
    development.click()
    expect(page.locator('#solo-development')).to_be_focused()
    button('Complete workout').click()
    expect(development).to_contain_text('75 XP to level 2')

    for _ in range(8):
        button('Train & simulate fixture').click()
    before = player_save()
    recent = page.get_by_role('region', name='Recent form')
    values = recent.locator('.solo-bar-track b')
    for label in ['Minutes', 'Assists', 'Rebounds', 'Points']:
        switch = recent.get_by_role('button', name=label)
        switch.click()
        expect(switch).to_have_attribute('aria-pressed', 'true')
        series = [game[label.lower()] for game in before['games']]
        expect(values).to_have_text([str(n) for n in series[-5:]])
        expect(recent.locator('dd').first).to_have_text(f'{sum(series[-5:]) / 5:.1f}')
    assert player_save() == before
    for width in [320, 390, 700, 768, 1031, 1280]:
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        assert page.locator('.solo-card').evaluate("""card =>
          card.querySelector('.player-portrait').getBoundingClientRect().right <=
          card.querySelector('.solo-portrait').getBoundingClientRect().right + 1"""), width

    button('Play to halftime').click()
    expect(development).to_contain_text('Training resumes')
    page.reload()
    button('Solo Player Career').click()
    page.get_by_role('button', name=re.compile('Jules Rowan')).click()
    expect(values).to_have_text([str(n) for n in series[-5:]])
    button('Play second half').click()
    after = player_save()
    expect(values).to_have_text([str(game['points']) for game in after['games'][-5:]])
    assert len(after['games']) == 9
    assert not errors, errors
    browser.close()
    print('Locker room workout, four metrics, responsive layout and halftime reload pass')
