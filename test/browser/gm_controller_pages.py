"""Pad-only pass over the rebuilt GM pages (Today card, Inbox, Board & Finance) on desktop,
TV and Steam Deck sizes. Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/gm_controller_pages.py"""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:4173')
SHOTS = os.environ.get('SCREENSHOT_DIR')
PAD = """(() => {
  const pad = {id: __ID__, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
    buttons: Array.from({length: 17}, () => ({pressed: false}))};
  Object.defineProperty(navigator, 'getGamepads', {value: () => [pad]});
  const sample = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  window.padInput = async ([input, held]) => {
    if (Array.isArray(input)) pad.axes = input;
    else pad.buttons[input].pressed = true;
    await sample();
    if (held) await new Promise(done => setTimeout(done, held));
    pad.axes = [0, 0, 0, 0];
    pad.buttons.forEach(b => b.pressed = false);
    await sample();
  };
})()"""
A, B, Y, LB, RB, LT, RT, MENU, UP, DOWN, LEFT, RIGHT = 0, 1, 3, 4, 5, 6, 7, 9, 12, 13, 14, 15
GLYPH = """([selector, pseudo]) => getComputedStyle(document.querySelector(selector), pseudo).content.replaceAll('"', '')"""


def exercise(browser, width, height, pad_id, face, glyphs, layout=None):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD.replace('__ID__', repr(pad_id)))
    if layout:
        page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    page.goto(URL)
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    hit = lambda value, hold=0: page.evaluate('args => window.padInput(args)', [value, hold])
    focused = lambda locator: locator.evaluate('el => el === document.activeElement')

    def reach(target, press, limit=14):
        for _ in range(limit):
            if focused(target):
                break
            hit(press)
        expect(target).to_be_focused()

    # Career setup by mouse (setup by pad is covered by controller_launch_flow).
    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    expect(page.locator('[data-opening-decision]')).to_be_visible()

    # Prompt bar appears with the right glyphs once the pad is used.
    bar = page.locator('.hd-prompt-bar')
    expect(bar).to_be_hidden()
    hit(LB)
    expect(button('Dashboard')).to_be_focused()
    expect(bar).to_be_visible()
    assert page.locator('body').get_attribute('data-controller-face') == face
    shown = [page.evaluate(GLYPH, ['.hd-prompt-bar .hd-pad-confirm', '::before']),
             page.evaluate(GLYPH, ['.hd-prompt-bar [data-pad="lb"]', '::before']),
             page.evaluate(GLYPH, ['.hd-prompt-bar [data-pad="rt"]', '::before'])]
    assert shown == glyphs, (shown, glyphs)

    # Today card: D-pad down visits each row in turn. The day's main action is the Continue dock,
    # which floats over every page: Y reaches it, and the D-pad passes it by.
    hit(RB)
    assert page.evaluate("!!document.activeElement.closest('.gm-career-view')")
    hit(DOWN)
    expect(button('Coach Live')).to_be_focused()
    advance = page.locator('[data-controller-primary]')
    expect(advance).to_have_text('Advance One Day')
    reach(button('Hands-on'), DOWN)
    assert not focused(advance), 'the D-pad stopped on the Continue dock'
    practice = ''
    for _ in range(4):
        hit(RIGHT)
        practice = page.evaluate("document.activeElement.labels?.[0]?.textContent ?? ''")
        if re.match(r'\s*(Tuesday|Thursday)\spractice', practice):
            break
    assert re.match(r'\s*(Tuesday|Thursday)\spractice', practice), repr(practice)
    # Closed dropdowns are passed over sideways instead of trapping the D-pad.
    plans = [page.get_by_label(day).input_value() for day in ('Tuesday practice', 'Thursday practice')]
    reach(button('Delegate to staff'), LEFT, 3)
    assert plans == [page.get_by_label(day).input_value() for day in ('Tuesday practice', 'Thursday practice')]
    hit(A)
    expect(button('Delegate to staff')).to_have_attribute('aria-pressed', 'true')
    hit(LEFT)
    hit(A)
    expect(button('Hands-on')).to_have_attribute('aria-pressed', 'true')
    # A opens a dropdown, the D-pad picks, B puts the old choice back and A keeps the new one.
    lead = page.get_by_label('Training lead')
    reach(lead, DOWN, 3)
    before = lead.input_value()
    hit(A)
    expect(lead).to_have_attribute('data-controller-editing', '')
    hit(DOWN)
    expect(lead).not_to_have_value(before)
    hit(B)
    expect(lead).to_have_value(before)
    expect(lead).not_to_have_attribute('data-controller-editing', '')
    expect(lead).to_be_focused()
    hit(A)
    hit(DOWN)
    chosen = lead.input_value()
    assert chosen != before
    hit(A)
    expect(lead).not_to_have_attribute('data-controller-editing', '')
    hit(RIGHT)
    expect(lead).not_to_be_focused()
    expect(lead).to_have_value(chosen)
    # Y (Triangle) jumps back to the main action from anywhere on the page.
    assert page.evaluate(GLYPH, ['.hd-prompt-bar .hd-pad-north', '::before']) == ('△' if face == 'symbols' else 'Y')
    expect(page.locator('.hd-prompt-bar [data-prompt="primary"]')).to_be_visible()
    hit(Y)
    expect(advance).to_be_focused()
    box = advance.bounding_box()
    assert box and box['y'] >= 0 and box['y'] + box['height'] <= height - 60, ('main action hidden', box)
    if SHOTS:
        page.screenshot(path=os.path.join(SHOTS, f'pad-dashboard-{width}x{height}{"-" + layout.lower() if layout else ""}.png'))

    # Menu opens settings; Menu or B closes it.
    hit(MENU)
    dialog = page.locator('dialog.gm-settings-dialog')
    expect(dialog).to_have_attribute('open', '')
    hit(MENU)
    expect(dialog).not_to_have_attribute('open', '')
    hit(MENU)
    expect(dialog).to_have_attribute('open', '')
    hit(B)
    expect(dialog).not_to_have_attribute('open', '')

    # RT opens the next page; filters and message actions are reachable.
    hit(RT)
    expect(button('Inbox')).to_have_attribute('aria-current', 'page')
    # The page opens on its recommended action when the inbox has one; the filters are the next row down.
    filters = page.get_by_role('button', name=re.compile(r'^All \d+$'))
    recommended = page.locator('.gm-inbox-next .gm-inbox-open')
    if recommended.count():
        expect(recommended).to_be_focused()
        reach(filters, DOWN, 4)
    else:
        expect(filters).to_be_focused()
    # Continue is on every page, so Y still has somewhere to go.
    expect(page.locator('.hd-prompt-bar [data-prompt="primary"]')).to_be_visible()
    unread = page.get_by_role('button', name=re.compile(r'^Unread \d+$'))
    reach(unread, RIGHT, 2)
    hit(A)
    expect(unread).to_have_attribute('aria-pressed', 'true')
    hit(RIGHT)
    expect(page.get_by_role('button', name=re.compile(r'^Pinned \d+$'))).to_be_focused()

    # LB to the menu, down to Board & Finance, RB into the page, choose a ticket price.
    hit(LB)
    expect(button('Inbox')).to_be_focused()
    reach(button('Board & Finance'), DOWN)
    hit(A)
    expect(button('Board & Finance')).to_have_attribute('aria-current', 'page')
    hit(RB)
    on_price = "() => !!document.activeElement.closest('.gm-price-option') && /^Set /.test(document.activeElement.textContent)"
    for _ in range(40):
        if page.evaluate(on_price):
            break
        hit(DOWN)
    assert page.evaluate(on_price), 'D-pad did not reach the ticket prices'
    label = page.evaluate('document.activeElement.textContent')
    hit(A)
    expect(page.get_by_role('button', name=label.replace('Set ', '').replace(' tickets', ' selected'))).to_be_visible()

    # Right stick scrolls long pages.
    top = page.evaluate('scrollY')
    if page.evaluate('document.documentElement.scrollHeight - innerHeight') > top + 80:
        hit([0, 0, 0, .95], 450)
        assert page.evaluate('scrollY') > top + 40, 'right stick did not scroll'

    # LT goes back one page.
    previous = page.evaluate("""() => { const items = [...document.querySelectorAll('.sidebar-nav .nav-item[aria-label]')]
      .filter(i => i.getAttribute('aria-label') !== 'Main menu' && !i.disabled);
      const at = items.findIndex(i => i.getAttribute('aria-current') === 'page'); return items[at - 1].getAttribute('aria-label'); }""")
    hit(LT)
    expect(button(previous)).to_have_attribute('aria-current', 'page')
    # Staff: the minutes table is entered with the D-pad, and a number field is edited by pad.
    button('Staff').click()
    caps = page.locator('input[aria-label$="fixture minutes cap"]')
    cap = caps.first
    hit(RB)
    reach(cap, DOWN, 60)
    expect(cap).to_have_value('')
    hit(A)
    expect(cap).to_have_attribute('data-controller-editing', '')
    hit(UP)
    expect(cap).to_have_value('0')
    hit(UP)
    expect(cap).to_have_value('5')
    hit(RIGHT)
    expect(cap).to_have_value('6')
    hit(B)
    expect(cap).to_have_value('')
    hit(A)
    for _ in range(3):
        hit(UP)
    expect(cap).to_have_value('10')
    hit(LEFT)
    hit(A)
    expect(cap).not_to_have_attribute('data-controller-editing', '')
    hit(DOWN)
    expect(caps.nth(1)).to_be_focused()
    expect(cap).to_have_value('9')

    # Large steps on a currency-converted salary must remain valid offers.
    button('Settings').click()
    page.get_by_role('combobox', name='Currency', exact=True).select_option('EUR')
    button('Done').click()
    button('Contract Offers').click()
    page.get_by_role('combobox', name='Free agent').select_option(index=1)
    salary = page.get_by_label('Annual salary (€)')
    salary.focus()
    hit(A)
    hit(RIGHT)
    expect(salary).to_have_value('1150')
    hit(UP)
    expect(salary).to_have_value('12650')
    hit(B)
    expect(salary).to_have_value('')
    assert not errors, errors
    page.close()
    print(f'{width}×{height}{" " + layout + " layout" if layout else ""}, {pad_id}: prompt bar {"/".join(glyphs)}, Today card rows, dropdown open/cancel/keep, Y Continue, Menu settings, RT Inbox filters, '
          f'LB/RB Board & Finance ticket price, right-stick scroll, LT and Staff minutes cap by pad passed.', flush=True)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    exercise(browser, 1920, 1080, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', 'letters', ['A', 'LB', 'RT'])
    exercise(browser, 1280, 800, 'Steam Virtual Gamepad (Vendor: 28de Product: 11ff)', 'steam', ['A', 'L1', 'R2'])
    # A Steam Deck starts in the TV layout (see docs/DESKTOP_BUILD.md).
    exercise(browser, 1280, 800, 'Steam Virtual Gamepad (Vendor: 28de Product: 11ff)', 'steam', ['A', 'L1', 'R2'], 'TV')
    exercise(browser, 1280, 720, 'DualSense Wireless Controller (Vendor: 054c)', 'symbols', ['×', 'L1', 'R2'])
    browser.close()
