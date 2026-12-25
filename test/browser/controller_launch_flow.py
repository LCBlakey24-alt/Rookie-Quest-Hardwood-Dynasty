"""Use standard-mapped pad input from launch to a new career, without a mouse or keyboard."""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:4173')
PAD = """(() => {
  const pad = {id: __ID__, connected: true, mapping: 'standard', axes: [0, 0],
    buttons: Array.from({length: 16}, () => ({pressed: false}))};
  Object.defineProperty(navigator, 'getGamepads', {value: () => [pad]});
  const sample = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  window.padInput = async ([input, held]) => {
    if (Array.isArray(input)) pad.axes = input;
    else pad.buttons[input].pressed = true;
    await sample();
    if (held) await new Promise(done => setTimeout(done, held));
    pad.axes = [0, 0];
    pad.buttons.forEach(b => b.pressed = false);
    await sample();
  };
})()"""

def exercise(browser, width, height, pad_id, glyph, motion):
    page = browser.new_page(viewport={'width':width, 'height':height}, reduced_motion=motion)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD.replace('__ID__', repr(pad_id)))
    page.goto(URL)
    def button(name):
        return page.get_by_role('button', name=name, exact=True)
    def hit(input_, hold=0):
        page.evaluate('args => window.padInput(args)', [input_, hold])
    if motion == 'no-preference':
        expect(button('Skip intro')).to_be_focused()
        hit(1)
    expect(button('New GM Career')).to_be_focused()
    # Stick drift leaves focus alone. Holding down scrolls after a delay.
    hit([0, .2], 430)
    expect(button('New GM Career')).to_be_focused()
    hit([0, .8], 455)
    expect(button('Settings')).to_be_focused()
    assert page.locator('body').get_attribute('data-controller-face') == glyph
    hit(0, 450)
    expect(page.get_by_role('heading', name='Settings')).to_be_focused()
    hit(13)
    expect(page.get_by_role('group', name='Interface layout').get_by_role('button', name='Standard', exact=True)).to_be_focused()
    for _ in range(3):
        hit(15)
    expect(button('TV')).to_be_focused()
    hit(0)
    expect(button('TV')).to_have_attribute('aria-pressed', 'true')
    hit(1)
    expect(button('Settings')).to_be_focused()
    hit(12)
    expect(button('Load Game')).to_be_focused()
    hit(0)
    expect(page.get_by_role('heading', name='Load Game')).to_be_focused()
    hit(1)
    expect(button('Load Game')).to_be_focused()
    hit(12)
    hit(0)
    expect(page.get_by_role('heading',name='Create your manager')).to_be_focused();hit(3);expect(button('Confirm manager profile')).to_be_focused();hit(0)
    league = button('BSBL · Great Britain')
    offer = button('View club offer: Bristol Breakers')
    expect(league).to_be_focused()
    hit(0)
    expect(offer).to_be_focused()
    hit(0)
    expect(page.get_by_role('heading',name='Bristol Breakers', exact=True)).to_be_focused()
    hit(1)
    expect(offer).to_be_focused()
    hit(0)
    accept = button('Accept job')
    for _ in range(15):
        if accept.evaluate("el => document.activeElement === el"):
            break
        hit(13)
    expect(accept).to_be_focused()
    hit(0)
    expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
    expect(page.locator('[data-opening-decision]')).to_be_focused()
    hit(4)
    expect(button('Dashboard')).to_be_focused()
    for destination in ('Inbox', 'GM Office', 'Roster'):
        hit(13)
        expect(button(destination)).to_be_focused()
    hit(0)
    expect(button('Roster')).to_have_attribute('aria-current','page')
    hit(5)
    assert page.evaluate("!!document.activeElement.closest('.gm-career-view')")
    hit(1)
    expect(button('Dashboard')).to_have_attribute('aria-current','page')
    hit(5)
    expect(page.locator('[data-opening-decision]')).to_be_focused()
    expect(page.get_by_text('Saving career…',exact=True)).to_have_count(0)
    page.reload()
    expect(button('Continue')).to_be_focused()
    hit(13)
    expect(button('New GM Career')).to_be_focused()
    hit(0)
    expect(page.get_by_role('heading',name='Create your manager')).to_be_focused();hit(3);hit(0)
    expect(league).to_be_focused()
    hit(1)
    expect(button('New GM Career')).to_be_focused()
    hit(12)
    expect(button('Continue')).to_be_focused()
    hit(0)
    expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
    expect(page.locator('[data-opening-decision]')).to_be_focused()
    assert not errors, errors
    page.close()
    print(f'{width}×{height}, {pad_id}: launch, settings, returning focus, offer, career and reload passed.', flush=True)


def navigate_to(target, press, limit):
    for _ in range(limit):
        if target.evaluate('el => el === document.activeElement'):
            break
        press()
    expect(target).to_be_focused()


def check_orlando_pad(browser):
    page = browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD.replace('__ID__', repr('Xbox Wireless Controller')))
    page.goto(URL)
    def button(name):
        return page.get_by_role('button', name=name, exact=True)
    def hit(index):
        page.evaluate('args => window.padInput(args)', [index, 0])
    expect(button('New GM Career')).to_be_focused()
    hit(0)
    expect(page.get_by_role('heading',name='Create your manager')).to_be_focused();hit(3);hit(0)
    expect(button('BSBL · Great Britain')).to_be_focused()
    navigate_to(button('NABL · US & Canada'), lambda: hit(13), 10)
    hit(0)
    expect(button('View club offer: Boston Foundry')).to_be_focused()
    navigate_to(button('View club offer: New York Sentinels'), lambda: hit(15), 3)
    target = button('View club offer: Orlando Comets')
    navigate_to(target, lambda: hit(13), 20)
    hit(0)
    expect(page.get_by_role('heading', name='Orlando Comets', exact=True)).to_be_focused()
    hit(1)
    expect(target).to_be_focused()
    expect(button('NABL · US & Canada')).to_have_attribute('aria-pressed', 'true')
    assert not errors, errors
    page.close()
    print('1280×720 Xbox pad: Britain to North America, Orlando offer and return to originating club passed.', flush=True)


def check_narrow_directory(browser):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    def button(name):
        return page.get_by_role('button', name=name, exact=True)
    def fits():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')

    button('Settings').click()
    page.get_by_role('combobox', name='Text size', exact=True).select_option('150')
    button('Back to main menu').click()
    button('New GM Career').press('Enter')
    button('Confirm manager profile').press('Enter')
    change = page.get_by_role('button', name=re.compile('Change league', re.I))
    expect(change).to_be_focused()
    page.keyboard.press('Escape')
    expect(button('New GM Career')).to_be_focused()
    page.keyboard.press('Enter')
    button('Confirm manager profile').press('Enter')
    expect(change).to_be_focused()
    league = button('NABL · US & Canada')
    expect(league).not_to_be_visible()
    expect(button('View club offer: Bristol Breakers')).to_be_visible()
    fits()
    custom = page.get_by_text('Create a custom club', exact=True)
    custom.press('Enter')
    club_name = page.get_by_placeholder('Club name', exact=True)
    club_name.fill('Harbour Five')
    review = button('Review custom club offer')
    review.press('Enter')
    expect(page.get_by_role('heading', name='Harbour Five', exact=True)).to_be_focused()
    page.keyboard.press('Escape')
    expect(review).to_be_focused()
    expect(club_name).to_have_value('Harbour Five')
    fits()
    custom.press('Enter')
    change.press('Enter')
    expect(league).to_be_visible()
    page.set_viewport_size({'width': 320, 'height': 700})
    fits()
    navigate_to(league, lambda: page.keyboard.press('Tab'), 18)
    page.keyboard.press('Enter')
    expect(page.get_by_role('button', name='View club offer: Boston Foundry')).to_be_focused()
    expect(league).not_to_be_visible()
    fits()
    target = button('View club offer: Orlando Comets')
    navigate_to(target, lambda: page.keyboard.press('Tab'), 50)
    card = page.get_by_role('article').filter(has=target)
    amount = card.locator('dt').filter(has_text='Room for new wages').locator('..').locator('dd').inner_text()
    assert re.fullmatch(r'\$[\d,]+ / yr', amount), amount
    page.keyboard.press('Enter')
    offer = page.get_by_role('region', name='Club offer')
    expect(offer.get_by_role('heading', name='Orlando Comets', exact=True)).to_be_focused()
    budget = offer.get_by_role('region', name='Opening budget')
    budget.get_by_text('Budget breakdown', exact=True).press('Enter')
    quoted = budget.locator('dt').filter(has_text='Room for new wages').locator('..').locator('dd')
    expect(quoted).to_be_visible()
    expect(quoted).to_have_text(amount)
    annual = budget.locator('dt').filter(has_text='Annual player budget').locator('..').locator('dd').inner_text()
    assert re.fullmatch(r'\$[\d,]+', annual), annual
    fits()
    page.keyboard.press('Escape')
    expect(target).to_be_focused()
    expect(page.get_by_role('heading', name='North American Basketball League', exact=True)).to_be_visible()
    expect(league).not_to_be_visible()
    page.keyboard.press('Enter')
    navigate_to(button('Accept job'), lambda: page.keyboard.press('Tab'), 14)
    page.keyboard.press('Enter')
    expect(page.locator('.gm-club-header')).to_contain_text('Orlando Comets')
    button('Career menu').press('Enter')
    button('Board & Finance').press('Enter')
    expect(page.get_by_role('article', name='Player payroll budget')).to_contain_text(f'Annual player budget: {annual}')
    assert not errors, errors
    page.close()
    print('Keyboard: 390px and 320px at 150% type, league choice, Orlando offer, return focus and accepted budget passed.', flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    exercise(browser,1920,1080,'Xbox Wireless Controller','letters','no-preference')
    exercise(browser,1280,720,'DualSense Wireless Controller','symbols','reduce')
    check_orlando_pad(browser)
    check_narrow_directory(browser)
    browser.close()
