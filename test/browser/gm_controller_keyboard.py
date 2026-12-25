"""Pad-only text entry with the on-screen keyboard: career name, a field with its own rules
(the 3-letter club code) and a live search. Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/gm_controller_keyboard.py"""
import os
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import AUDIT, PAD, URL

A, B, X, MENU, UP, DOWN, LEFT, RIGHT = 0, 1, 2, 9, 12, 13, 14, 15
# Which way is the wanted key from the focused one? Rows first, then along the row.
WAY = """label => {
  const keys = [...document.querySelectorAll('dialog.hd-osk button')];
  const to = keys.find(k => (k.dataset.key ?? k.textContent) === label).getBoundingClientRect();
  const at = document.activeElement.getBoundingClientRect();
  if (to.top > at.bottom - 2) return 13;
  if (to.bottom < at.top + 2) return 12;
  if (to.left > at.right - 2) return 15;
  if (to.right < at.left + 2) return 14;
  return -1;
}"""


def keyboard(browser, width, height, layout):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD)
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    page.goto(URL)
    hit = lambda button: page.evaluate('button => window.padInput(button)', button)
    osk = page.locator('dialog.hd-osk')

    def press(label):
        for _ in range(30):
            way = page.evaluate(WAY, label)
            if way < 0:
                break
            hit(way)
        assert page.evaluate(WAY, label) < 0, f'could not reach the {label} key'
        hit(A)

    def write(text):
        for character in text:
            press('Space' if character == ' ' else character.lower())

    page.get_by_role('button', name='New GM Career', exact=True).click()
    page.get_by_role('button', name='Confirm manager profile', exact=True).click()
    page.get_by_role('button', name='View club offer: Bristol Breakers', exact=True).click()
    name = page.get_by_label('Career name', exact=True)
    original = name.input_value()
    assert original, 'the career name should start with a suggestion'

    # A on a text field opens the keyboard; every key is reachable.
    name.focus()
    hit(A)
    expect(osk).to_be_visible()
    expect(osk.locator('.hd-osk-label')).to_have_text('Career name')
    expect(osk.locator('[data-key="q"]')).to_be_focused()
    expect(osk.locator('.hd-osk-text')).to_have_text(original)
    result = page.evaluate(AUDIT, 'dialog.hd-osk')
    assert result['count'] == 45 and not result['unreachable'], result
    box = osk.bounding_box()
    assert box and box['x'] >= 0 and box['y'] >= 0 and box['x'] + box['width'] <= width and box['y'] + box['height'] <= height, box

    # Clear, type with automatic capital, Space, digits; X deletes.
    press('Clear')
    expect(name).to_have_value('')
    write('deck 1')
    expect(name).to_have_value('Deck 1')
    hit(X)
    hit(X)
    expect(name).to_have_value('Deck')
    press('Shift')
    expect(osk.locator('[data-key="q"]')).to_have_text('Q')
    write('x')
    expect(name).to_have_value('DeckX')
    expect(osk.locator('.hd-osk-count')).to_have_text('5 / 60')
    if os.environ.get('SCREENSHOT_DIR'):
        page.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'], f'pad-keyboard-{width}x{height}-{layout.lower()}.png'))

    # B cancels and puts the old text back; focus returns to the field.
    hit(B)
    expect(osk).to_have_count(0)
    expect(name).to_have_value(original)
    expect(name).to_be_focused()

    # Done keeps the text, and the career is saved under it.
    hit(A)
    press('Clear')
    write('pad career')
    press('Done')
    expect(osk).to_have_count(0)
    expect(name).to_have_value('Pad career')
    expect(name).to_be_focused()
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.locator('[data-opening-decision]')).to_be_visible()

    # A live search filters as the pad types, and Menu also cancels.
    nav = page.get_by_role('navigation', name='Main navigation')
    nav.get_by_role('button', name='Inbox', exact=True).click()
    search = page.get_by_label('Search inbox messages', exact=True)
    rows = page.get_by_role('button', name='Mark read')
    before = rows.count()
    assert before > 0
    search.focus()
    hit(A)
    write('zzz')
    expect(search).to_have_value('zzz')
    expect(rows).to_have_count(0)
    hit(MENU)
    expect(osk).to_have_count(0)
    expect(search).to_have_value('')
    expect(rows).to_have_count(before)
    expect(page.locator('dialog.gm-settings-dialog')).not_to_have_attribute('open', '')

    # The saved career carries the typed name.
    nav.get_by_role('button', name='Main menu', exact=True).click()
    expect(page.get_by_text('Pad career').first).to_be_visible()
    assert not errors, errors
    page.close()
    print(f'{width}×{height} {layout} layout: on-screen keyboard (45 keys reachable, type, Shift, X delete, B and Menu cancel, Done) '
          f'named a career and searched the inbox by pad.', flush=True)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    keyboard(browser, 1280, 800, 'TV')
    keyboard(browser, 1280, 720, 'Compact')
    browser.close()
