"""PC keyboard shortcuts that mirror the pad: Q and E switch pages, Space jumps to the day's
main action and plays or pauses a live match. They must never steal keys from a text field or
from a focused control. Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/keyboard_shortcuts.py"""
import os
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import URL


def shortcuts(browser):
    page = browser.new_page(viewport={'width': 1920, 'height': 1080}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    page.get_by_role('button', name='New GM Career', exact=True).click()
    # Shortcuts do nothing outside a career.
    page.keyboard.press('e')
    page.keyboard.press('Space')
    page.get_by_role('button', name='View club offer: Bristol Breakers', exact=True).click()
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.locator('[data-opening-decision]')).to_be_visible()
    nav = page.get_by_role('navigation', name='Main navigation')
    current = lambda name: expect(nav.get_by_role('button', name=name, exact=True)).to_have_attribute('aria-current', 'page')
    # A page switch moves focus to the new page's first action two frames later. Wait past that
    # before clearing focus, or it can land after the blur and take Space for itself.
    nothing_selected = lambda: page.evaluate('''() => new Promise(done => requestAnimationFrame(() =>
        requestAnimationFrame(() => requestAnimationFrame(() => { document.activeElement.blur(); done(); }))))''')

    # Q and E: previous and next page, wrapping at the ends like LT and RT.
    current('Dashboard')
    page.keyboard.press('e')
    current('Inbox')
    page.keyboard.press('q')
    current('Dashboard')
    page.keyboard.press('q')
    current('Analytics')
    page.keyboard.press('e')
    current('Dashboard')
    # With a modifier held the key is not a shortcut (Ctrl+E, Shift+Q and so on stay free).
    for combo in ('Shift+E', 'Control+e', 'Alt+q'):
        page.keyboard.press(combo)
    current('Dashboard')

    # Typing keeps every key: the letters and the space go into the field.
    page.keyboard.press('e')
    current('Inbox')
    search = page.get_by_label('Search inbox messages', exact=True)
    search.click()
    page.keyboard.type('queen e')
    expect(search).to_have_value('queen e')
    current('Inbox')
    search.fill('')

    # Space with nothing selected jumps to the day's main action; Space again presses it.
    page.keyboard.press('Escape')
    nothing_selected()
    page.keyboard.press('q')
    current('Dashboard')
    nothing_selected()
    advance = page.locator('[data-controller-primary]')
    expect(advance).to_have_text('Advance One Day')
    expect(page.get_by_text('Season 1 · Week 1 · Monday', exact=True)).to_be_visible()
    page.keyboard.press('Space')
    expect(advance).to_be_focused()
    expect(page.get_by_text('Season 1 · Week 1 · Monday', exact=True)).to_be_visible()
    box = advance.bounding_box()
    assert box and 0 <= box['y'] and box['y'] + box['height'] <= 1080, f'the main action is off screen: {box}'
    page.keyboard.press('Space')
    expect(page.get_by_text('Season 1 · Week 1 · Tuesday', exact=True)).to_be_visible()

    # A focused control keeps its own Space: here it opens the page it names, not the main action.
    nav.get_by_role('button', name='Roster', exact=True).focus()
    page.keyboard.press('Space')
    current('Roster')
    expect(page.get_by_text('Season 1 · Week 1 · Tuesday', exact=True)).to_be_visible()

    # Live match: Space plays and pauses straight away, like a video player.
    nav.get_by_role('button', name='Dashboard', exact=True).click()
    page.get_by_role('button', name='Coach Live', exact=True).click()
    expect(page.locator('main.live-coaching-page')).to_be_visible()
    state = page.locator('.broadcast-state')
    main = page.locator('[data-controller-primary]')
    expect(main).to_have_text('Tip Off')
    nothing_selected()
    page.keyboard.press('Space')
    expect(state).to_have_text('Playing')
    page.keyboard.press('Space')
    expect(state).to_have_text('Paused')
    # Q and E do not leave a match in progress.
    page.keyboard.press('e')
    expect(page.locator('main.live-coaching-page')).to_be_visible()
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
        shortcuts(browser)
        browser.close()
    print('Keyboard: Q/E switch pages, Space finds and presses the main action and plays/pauses a live match; fields and focused controls keep their keys.')
