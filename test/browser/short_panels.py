"""Native modal focus, controller dismissal and interruptible motion on the phone and settings panels."""
import os
import re

from playwright.sync_api import expect, sync_playwright


def button(parent, name):
    return parent.get_by_role('button', name=name, exact=True)


def open_panel(trigger, panel, motion=True):
    durations = trigger.evaluate("""(trigger, selector) => {
      trigger.click();
      const dialog = document.querySelector(selector);
      getComputedStyle(dialog).opacity;
      return dialog.getAnimations().filter(a => a.transitionProperty === 'opacity' || a.animationName === 'gm-panel-open')
        .map(a => a.effect.getTiming().duration);
    }""", panel)
    assert (any(180 <= d <= 220 for d in durations) if motion else not durations), durations


def close_panel(dialog, close_name, trigger, motion=True):
    # Read the closing frame synchronously, while the outgoing panel still covers the centre of the window.
    result = button(dialog, close_name).evaluate("""closeButton => {
      const panel = closeButton.closest('dialog');
      const box = panel.getBoundingClientRect();
      closeButton.click();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      getComputedStyle(panel).opacity;
      return {closed: !panel.open, clear: !!hit && !panel.contains(hit),
        fading: panel.getAnimations().some(a => a.transitionProperty === 'opacity')};
    }""")
    # Older Chromium builds use the instant-close fallback so the outgoing
    # panel cannot capture pointer or focus input after the native modal closes.
    can_animate_exit = dialog.evaluate("""() => CSS.supports(
      '(transition-behavior: allow-discrete) and (overlay: auto) and (interactivity: inert)'
    )""")
    assert result == {'closed': True, 'clear': True, 'fading': motion and can_animate_exit}, result
    expect(trigger).to_be_focused()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1920, 'height': 1080})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script("""(() => {
      const pad = {connected: true, mapping: 'standard', buttons: Array.from({length: 16}, () => ({pressed: false}))};
      Object.defineProperty(navigator, 'getGamepads', {value: () => [pad]});
      window.pressPad = async index => {
        const twoFrames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        pad.buttons[index].pressed = true;
        await twoFrames();
        pad.buttons[index].pressed = false;
        await twoFrames();
      };
    })()""")
    page.goto(os.environ.get('GAME_URL', 'http://127.0.0.1:4173'))
    button(page, 'Settings').click()
    button(page, 'TV').click()
    button(page, 'Back to main menu').click()
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'View club offer: Bristol Breakers').click()
    button(page, 'Accept job').click()
    phone = page.locator('.gm-phone-dialog')
    settings = page.locator('.gm-settings-dialog')
    launchers = page.locator('.gm-phone-quick')
    expect(launchers).to_have_count(2)
    email, texts = launchers.all()
    preferences = button(page, 'Settings')

    open_panel(email, '.gm-phone-dialog')
    expect(phone).to_have_js_property('open', True)
    expect(phone.get_by_role('heading', name='GM phone')).to_be_focused()
    preferences.evaluate('el => el.focus()')
    assert phone.evaluate('el => el.matches(":modal") && el.contains(document.activeElement)')
    # Let an entrance finish so the full exit has a starting frame.
    phone.evaluate('el => Promise.all(el.getAnimations().map(a => a.finished))')
    close_panel(phone, 'Close phone', email)

    # Reopen from the other launcher before the previous close event and exit animation finish.
    texts.evaluate("""async launch => {
      const phone = launch.closest('.gm-phone').querySelector('dialog');
      launch.click();
      const firstClose = new Promise(resolve => phone.addEventListener('close', resolve, {once: true}));
      phone.querySelector('[aria-label="Close phone"]').click();
      launch.click();
      await firstClose;
    }""")
    expect(phone.get_by_role('heading', name='Texts', exact=True)).to_be_visible()
    expect(phone.get_by_role('heading', name='GM phone')).to_be_focused()
    page.keyboard.press('Escape')
    expect(phone).to_have_js_property('open', False)
    expect(texts).to_be_focused()

    open_panel(preferences, '.gm-settings-dialog')
    page.evaluate('window.pressPad(1)')
    expect(settings).to_have_js_property('open', False)
    expect(preferences).to_be_focused()

    preferences.click()
    button(settings, 'Reduced').click()
    expect(page.locator('body')).to_have_class(re.compile('reduced-motion'))
    close_panel(settings, 'Done', preferences, motion=False)
    open_panel(email, '.gm-phone-dialog', motion=False)
    close_panel(phone, 'Close phone', email, motion=False)

    preferences.click()
    # Interface layout has a Standard choice too, so name the group.
    settings.get_by_role('group', name='Motion').get_by_role('button', name='Standard', exact=True).click()
    page.emulate_media(reduced_motion='reduce')
    close_panel(settings, 'Done', preferences, motion=False)
    page.set_viewport_size({'width': 390, 'height': 844})
    open_panel(texts, '.gm-phone-dialog', motion=False)
    close_panel(phone, 'Close phone', texts, motion=False)
    assert not errors, errors
    print('Phone and settings passed 200ms motion, modal focus, rapid reopen, Escape, emulated controller B and both reduced-motion preferences.')
    browser.close()
