"""Pad reachability audit. On the title and setup screens, every front-office page, Settings, the phone
and a player profile, each control must be reachable with the D-pad alone from the screen's first control.
The Continue button is the one exception: the D-pad skips it, so it must be reachable with Y.
(The match screens are audited in gm_controller_match.py.)
Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/gm_controller_reach.py"""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:4173')
PAD = """(() => {
  const pad = {id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)', connected: true, mapping: 'standard',
    axes: [0, 0, 0, 0], buttons: Array.from({length: 17}, () => ({pressed: false}))};
  Object.defineProperty(navigator, 'getGamepads', {value: () => [pad]});
  const sample = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  window.padConnected = connected => { pad.connected = connected; if (connected) window.dispatchEvent(new Event('gamepadconnected')); };
  window.padInput = async button => {
    pad.buttons[button].pressed = true;
    await sample();
    pad.buttons.forEach(b => b.pressed = false);
    await sample();
  };
})()"""
# Builds the graph of D-pad moves between the controls in `scope`, then walks it from the first control.
AUDIT = """async scope => {
  const focusable = 'a[href], button, input, select, textarea, summary, [tabindex]';
  const interactive = 'a[href], button, input, select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="option"]';
  const usable = el => !el.matches(':disabled, [tabindex="-1"]') &&
    !el.closest('[hidden], [inert], details:not([open]) > :not(summary)') && el.getClientRects().length > 0;
  const found = [...document.querySelectorAll(scope + ' :is(' + focusable + ')')].filter(usable);
  // A scrolling region that holds controls is deliberately not a pad stop; its controls are.
  const controls = found.filter(el => el.matches(interactive) || !found.some(inner => inner !== el && el.contains(inner)));
  const index = new Map(controls.map((control, i) => [control, i]));
  const moves = controls.map(() => []);
  for (const [i, control] of controls.entries()) {
    for (const button of [12, 13, 14, 15]) {
      control.focus();
      if (document.activeElement !== control) continue;
      await window.padInput(button);
      const to = document.activeElement;
      if (to !== control && index.has(to)) moves[i].push(index.get(to));
    }
  }
  const seen = new Set([0]);
  const queue = [0];
  while (queue.length) for (const next of moves[queue.shift()]) if (!seen.has(next)) { seen.add(next); queue.push(next); }
  // The Continue button is left out of D-pad moves on purpose; Y must reach it instead.
  for (const [i, control] of controls.entries()) {
    if (seen.has(i) || !control.matches('[data-dpad-skip][data-controller-primary]')) continue;
    controls[0].focus();
    await window.padInput(3);
    if (document.activeElement === control) seen.add(i);
  }
  const name = el => el.tagName.toLowerCase() + ' "' + (el.getAttribute('aria-label') || el.labels?.[0]?.textContent ||
    el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 40) + '"';
  return {count: controls.length, unreachable: controls.filter((_, i) => !seen.has(i)).map(name)};
}"""


def audit(browser, width, height, layout):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD)
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    page.goto(URL)
    controls = 0
    problems = []

    def check(name, scope, least=1):
        nonlocal controls
        result = page.evaluate(AUDIT, scope)
        assert result['count'] >= least, (name, result)
        controls += result['count']
        if result['unreachable']:
            problems.append((name, result['unreachable']))

    # Title, club choice and club offer.
    expect(page.locator('#hd-title-new')).to_be_visible()
    check('Title', 'main.landing-screen', 3)
    page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
    expect(page.get_by_role('button', name='View club offer: Bristol Breakers', exact=True)).to_be_visible()
    check('Club choice', 'main', 20)
    page.get_by_role('button', name='View club offer: Bristol Breakers', exact=True).click()
    expect(page.get_by_role('button', name='Accept job', exact=True)).to_be_visible()
    check('Club offer', 'main', 3)
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.locator('[data-opening-decision]')).to_be_visible()
    nav = page.get_by_role('navigation', name='Main navigation')
    pages = [name for name in nav.locator('button:enabled').evaluate_all('items => items.map(i => i.getAttribute("aria-label"))')
             if name and name != 'Main menu']
    assert len(pages) >= 18, pages
    for name in pages:
        nav.get_by_role('button', name=name, exact=True).click()
        expect(nav.get_by_role('button', name=name, exact=True)).to_have_attribute('aria-current', 'page')
        page.evaluate('window.padInput(5)')
        check(name, '.content-area')
    # Settings, opened with the Menu button and closed with B.
    page.evaluate('window.padInput(9)')
    expect(page.locator('dialog.gm-settings-dialog')).to_have_attribute('open', '')
    check('Settings', 'dialog.gm-settings-dialog', 10)
    page.evaluate('window.padInput(1)')
    expect(page.locator('dialog.gm-settings-dialog')).not_to_have_attribute('open', '')
    # The phone and its Email and Texts apps.
    phone = page.locator('dialog.gm-phone-dialog')
    for name, opener in (('Phone', '.gm-phone-launch'), ('Email', '.gm-phone-quick >> nth=0'), ('Texts', '.gm-phone-quick >> nth=1')):
        page.locator(opener).click()
        expect(phone).to_have_attribute('open', '')
        check(name, 'dialog.gm-phone-dialog', 4)
        for _ in range(4):
            if phone.get_attribute('open') is None:
                break
            page.evaluate('window.padInput(1)')
        expect(phone).not_to_have_attribute('open', '')
    # A player profile, opened from the roster.
    nav.get_by_role('button', name='Roster', exact=True).click()
    page.locator('[data-profile-player]').first.click()
    expect(page.locator('.gm-profile-back')).to_be_visible()
    check('Player profile', '.content-area', 8)
    assert not problems, problems
    assert not errors, errors
    page.close()
    print(f'{width}×{height} {layout} layout: all {controls} controls on the title and setup screens, {len(pages)} front-office pages, '
          f'Settings, the phone and a player profile are reachable by D-pad.', flush=True)


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
        audit(browser, 1280, 800, 'Compact')
        audit(browser, 1280, 800, 'TV')
        browser.close()
