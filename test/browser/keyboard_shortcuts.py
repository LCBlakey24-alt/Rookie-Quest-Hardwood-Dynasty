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
    page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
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


def changing_keys(browser):
    """Every shortcut can be moved, clashes swap, refused keys explain themselves, and the choice outlasts a reload."""
    page = browser.new_page(viewport={'width': 1600, 'height': 1000}, reduced_motion='reduce')
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    shortcut = lambda name: page.locator('.hd-options-row', has_text=name).get_by_role('button')
    notice = page.get_by_role('status', name='Keyboard shortcuts')
    button('Settings').click()
    # Escape keeps the old key, refused keys say why, and neither leaves the page.
    shortcut('Next page').click()
    expect(shortcut('Next page')).to_have_text('Press a key…')
    page.keyboard.press('Tab')
    expect(notice).to_contain_text('Tab moves between controls')
    page.keyboard.press('Control+x')
    expect(notice).to_contain_text('on its own')
    page.keyboard.press('Escape')
    expect(shortcut('Next page')).to_have_text('E')
    expect(page.get_by_role('heading', name='Settings', exact=True)).to_be_visible()
    # Leaving the button stops listening: the next key is an ordinary key again.
    shortcut('Next page').click()
    shortcut('Previous page').focus()
    expect(shortcut('Next page')).to_have_text('E')
    # A key in use swaps, by keyboard alone. Space answers the question without pressing the button again.
    shortcut('Next page').focus()
    page.keyboard.press('Enter')
    page.keyboard.press('q')
    expect(notice).to_contain_text('Next page: Q. Previous page moved to E.')
    shortcut('Main action').focus()
    page.keyboard.press('Enter')
    page.keyboard.press('g')
    expect(shortcut('Main action')).to_have_text('G')
    shortcut('Open the phone').focus()
    page.keyboard.press('Enter')
    page.keyboard.press('Space')
    expect(shortcut('Open the phone')).to_have_text('Space')
    expect(page.locator('[data-listening]')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.reload()
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job'):
        button(name).click()
    nav = page.get_by_role('navigation', name='Main navigation')
    current = lambda name: expect(nav.get_by_role('button', name=name, exact=True)).to_have_attribute('aria-current', 'page')
    current('Dashboard')
    page.keyboard.press('q')
    current('Inbox')
    page.keyboard.press('e')
    current('Dashboard')
    # Two presses of the moved main action do what two presses of Space did, even from another button.
    nav.get_by_role('button', name='Dashboard', exact=True).focus()
    expect(page.get_by_text('Season 1 · Week 1 · Monday', exact=True)).to_be_visible()
    page.keyboard.press('g')
    expect(page.locator('[data-controller-primary]')).to_be_focused()
    page.keyboard.press('g')
    expect(page.get_by_text('Season 1 · Week 1 · Tuesday', exact=True)).to_be_visible()
    # Settings opens and closes with its key, the phone opens with its own, and Settings does not close the phone.
    page.evaluate('document.activeElement.blur()')
    page.keyboard.press('o')
    dialog = page.get_by_role('dialog', name='Settings')
    expect(dialog).to_be_visible()
    # Inside the dialog, Escape while choosing a key keeps the dialog open.
    dialog.locator('.hd-options-row', has_text='Next page').get_by_role('button').click()
    page.keyboard.press('Escape')
    expect(dialog).to_be_visible()
    expect(dialog.locator('[data-listening]')).to_have_count(0)
    page.keyboard.press('o')
    expect(dialog).not_to_be_visible()
    page.evaluate('document.activeElement.blur()')
    page.keyboard.press('Space')
    phone = page.locator('dialog.gm-phone-dialog')
    expect(phone).to_have_attribute('open', '')
    page.keyboard.press('o')
    expect(phone).to_have_attribute('open', '')
    page.keyboard.press('Escape')
    page.evaluate('document.activeElement.blur()')
    page.keyboard.press('o')
    button('Use the standard keys').click()
    expect(dialog.locator('.hd-options-key')).to_have_text(['Q', 'E', 'Space', 'O', 'P'])
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
        shortcuts(browser)
        changing_keys(browser)
        browser.close()
    print('Keyboard: Q/E switch pages, Space finds and presses the main action and plays/pauses a live match; fields and focused controls keep their keys. Every shortcut can be changed.')
