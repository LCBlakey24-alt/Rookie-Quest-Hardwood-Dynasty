"""Exercise live broadcast cues, both reduced-motion settings and TV controller input."""
import os
from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def setup(browser, motion):
    page = browser.new_page(viewport={'width': 1920, 'height': 1080},
                            reduced_motion='reduce' if motion == 'system' else 'no-preference')
    page.add_init_script("""(() => {
      const pad = { connected: true, mapping: 'standard', buttons: Array.from({length: 16}, () => ({pressed: false})) };
      Object.defineProperty(navigator, 'getGamepads', {value: () => [pad]});
      const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      window.tapPad = async i => {
        pad.buttons[i].pressed = true; await frames();
        pad.buttons[i].pressed = false; await frames();
      };
      window.matchCues = [];
      document.addEventListener('animationstart', e => {
        if (e.animationName.startsWith('broadcast-')) window.matchCues.push(e.animationName);
      });
    })()""")
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))
    button(page, 'Settings').click()
    button(page, 'TV').click()
    if motion == 'game':
        button(page, 'Reduced').click()
    button(page, 'Back to main menu').click()
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'View club offer: Bristol Breakers').click()
    button(page, 'Accept job').click()
    button(page, 'Coach Live').click()
    return page


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = setup(browser, 'standard')
    score = page.get_by_role('region', name='Live score', exact=True)
    feed = page.get_by_role('region', name='Play by play', exact=True)
    assert not page.evaluate('window.matchCues.length')
    page.get_by_label('Playback speed').select_option('Slow')
    button(page, 'Tip Off').focus()
    page.evaluate('window.tapPad(15)')  # Right to one-minute playback, then back to tip-off.
    expect(button(page, 'Play Next Minute')).to_be_focused()
    page.evaluate('window.tapPad(14)')
    expect(button(page, 'Tip Off')).to_be_focused()
    page.evaluate('window.tapPad(0)')
    page.wait_for_function("window.matchCues.includes('broadcast-score') && window.matchCues.includes('broadcast-play')")
    expect(button(page, 'Pause and Coach')).to_be_focused()
    page.evaluate('window.tapPad(0)')
    expect(button(page, 'Resume Play')).to_be_focused()
    expect(page.get_by_label('Slot 1', exact=True)).to_be_enabled()
    numbers = score.inner_text()
    feed_text = feed.inner_text()
    page.wait_for_function("""!document.getAnimations().some(a => a.animationName?.startsWith('broadcast-'))""")
    assert score.inner_text() == numbers and feed.inner_text() == feed_text
    played = page.evaluate('window.matchCues.length')
    # The pad was used last, so its prompts are docked under a match that scrolls in its own area.
    # A mouse click must still land on what was pressed, and hiding the prompts must not move it.
    key_plays = page.get_by_label('Key plays only')
    key_plays.scroll_into_view_if_needed()
    pad_prompts = "document.body.classList.contains('controller-input')"
    assert page.evaluate(pad_prompts) and page.evaluate("document.querySelector('.live-match-workspace').scrollTop") > 200
    place = key_plays.bounding_box()['y']
    key_plays.check()
    assert not page.evaluate(pad_prompts)
    assert abs(key_plays.bounding_box()['y'] - place) <= 2, (place, key_plays.bounding_box()['y'])
    # Picking the pad up again docks the prompts without losing the place either.
    page.evaluate('window.tapPad(4)')
    assert page.evaluate(pad_prompts)
    assert abs(key_plays.bounding_box()['y'] - place) <= 2, (place, key_plays.bounding_box()['y'])
    page.get_by_label('Period', exact=True).select_option('0')
    page.get_by_label('Key plays only').uncheck()
    page.get_by_label('Period', exact=True).select_option('-1')
    page.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    assert page.evaluate('window.matchCues.length') == played and score.inner_text() == numbers

    page.get_by_label('Playback speed').select_option('Fast')
    page.clock.install()
    button(page, 'Resume Play').click()
    for _ in range(60):
        if button(page, 'Start Q2').count():
            break
        page.clock.run_for(1000)
    interval = page.get_by_role('status').filter(has_text='Q1 complete')
    expect(interval).to_be_visible()
    assert interval.evaluate("e => getComputedStyle(e, '::after').animationName") == 'broadcast-break'
    expect(button(page, 'Start Q2')).to_be_enabled()
    expect(page.get_by_label('Pace', exact=True)).to_be_enabled()
    page.close()

    for source in ['system', 'game']:
        page = setup(browser, source)
        for _ in range(10):
            button(page, 'Play Next Minute').click()
        expect(page.get_by_role('status').filter(has_text='Q1 complete')).to_be_visible()
        assert page.locator('.live-feed li').count() > 0
        assert page.evaluate("Array.from(document.querySelectorAll('.broadcast-team > strong')).some(el => +el.textContent > 0)")
        expect(button(page, 'Start Q2')).to_be_enabled()
        assert not page.evaluate('window.matchCues.length'), source
        if source == 'system':
            board = page.get_by_role('region', name='Live score', exact=True)
            at_break = board.inner_text()
            page.emulate_media(reduced_motion='no-preference')
            expect(page.locator('.live-coaching')).to_have_attribute('data-reduced-motion', 'false')
            assert board.inner_text() == at_break and button(page, 'Start Q2').is_enabled()
            assert not page.evaluate('window.matchCues.length')
        page.close()
    browser.close()
    print('TV gamepad tip-off and pause, score/play cues, static paused filters, quarter change, system and game reduced motion passed.')
