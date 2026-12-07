"""Use standard-mapped pad input from launch to a new career, without a mouse or keyboard."""
import os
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
    expect(button('Normal')).to_be_focused()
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
    hit(13)
    hit(13)
    expect(button('Roster')).to_be_focused()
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

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    exercise(browser,1920,1080,'Xbox Wireless Controller','letters','no-preference')
    exercise(browser,1280,720,'DualSense Wireless Controller','symbols','reduce')
    browser.close()
