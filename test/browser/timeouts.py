"""A GM asks for a timeout while a minute is on, takes it back, asks again, picks what to say, and it is spent once and kept
through a reload. A rival's timeout stops play too, unless the staff are in charge. Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/timeouts.py"""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
# How long a minute takes to play depends on what happens in it.
expect.set_options(timeout=40000)


def shot(page, name):
    if path := os.getenv('SCREENSHOT_DIR'):
        page.screenshot(path=os.path.join(path, name + '.png'))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.add_init_script("""if (!localStorage.getItem('hardwood-live-playback-speed')) for (const [key, value] of
      [['hardwood-court-dimension', 'flat'], ['hardwood-live-court-coverage', 'highlights'], ['hardwood-live-playback-speed', 'Fast']]) localStorage.setItem(key, value);""")
    page.goto(URL)

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    for name in ('New GM Career', 'View club offer: Bristol Breakers', 'Accept job', 'Coach Live'):
        button(name).click()
    call, desk, feed = page.locator('.timeout-button'), page.locator('.timeout-desk'), page.locator('.live-feed')
    own, theirs = page.locator('.broadcast-timeouts').nth(0), page.locator('.broadcast-timeouts').nth(1)
    expect(call).to_have_count(0)
    expect(own).to_have_attribute('aria-label', '2 timeouts left')

    # Asked for during a minute, it waits for the end of it, and can be taken back.
    button('Tip Off').click()
    call.click()
    expect(call).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('.coaching-hint')).to_contain_text('Timeout at the end of this minute.')
    call.click()
    expect(call).to_have_attribute('aria-pressed', 'false')
    call.click()
    expect(desk).to_contain_text('Timeout · Bristol Breakers')
    expect(desk).to_contain_text('1 left after this one.')
    expect(page.locator('.broadcast-state')).to_have_text('Timeout')
    clock = page.locator('.broadcast-clock > strong').inner_text()
    button('Keep the timeout').click()
    expect(desk).to_have_count(0)
    expect(own).to_have_attribute('aria-label', '2 timeouts left')

    # Asked for again while the match is stopped, it opens at once. One talk is chosen, and the match goes on.
    call.click()
    talks = desk.locator('.timeout-talks button')
    expect(talks).to_have_count(3)
    expect(desk.locator('[aria-pressed="true"]')).to_have_count(1)
    talks.nth(1).click()
    expect(talks.nth(1)).to_have_attribute('aria-pressed', 'true')
    expect(desk.locator('[aria-pressed="true"]')).to_have_count(1)
    shot(page, 'timeout-panel')
    button('Back to Play').click()
    expect(page.locator('.court-outcome h2')).to_have_text('Timeout')
    shot(page, 'timeout-huddle')
    # No marker of the two huddles is cut off by the edge of the court.
    top = page.locator('.court-lens svg').bounding_box()['y']
    assert all(box['y'] > top for box in page.evaluate("[...document.querySelectorAll('[data-runner] rect')].map(one => ({ y: one.getBoundingClientRect().top }))")) or page.locator('.court-outcome h2').inner_text() != 'Timeout'
    button('Pause and Coach').click()
    if button('Finish this minute').count():
        button('Finish this minute').click()
    expect(own).to_have_attribute('aria-label', '1 timeout left')
    expect(feed).to_contain_text(f'Q1 · {clock}')
    assert feed.locator('li').filter(has_text='Timeout, Bristol Breakers. The coach demands stops.').count() == 1
    expect(button('Finish this minute')).to_have_count(0)
    print('one timeout asked for, taken back, taken and spent once', flush=True)

    # It is still spent after a cold reload.
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    expect(own).to_have_attribute('aria-label', '1 timeout left')
    assert feed.locator('li').filter(has_text='Timeout, Bristol Breakers').count() == 1

    # A rival who stops the game stops it for the manager as well. Nobody is asked for a talk of their own.
    primary = page.locator('.live-clock-controls .primary-action')

    def play_until(done, turns=400):
        for _ in range(turns):
            if done():
                return True
            label = primary.inner_text().strip()
            if label.startswith('Start') or label in ('Resume Play', 'Tip Off'):
                primary.click()
            elif label == 'View Results':
                return done()
            page.wait_for_timeout(150)
        return done()

    assert play_until(lambda: desk.count() > 0), 'no rival called a timeout in a whole match'
    expect(desk).not_to_contain_text('Bristol Breakers')
    expect(talks).to_have_count(0)
    expect(call).to_be_disabled()
    expect(page.get_by_label('Slot 1')).to_be_enabled()
    before = theirs.get_attribute('aria-label')
    shot(page, 'timeout-rival')
    button('Play Next Minute').click()
    expect(desk).to_have_count(0)
    assert theirs.get_attribute('aria-label') != before
    print('a rival timeout stops the match for both benches:', before, '->', theirs.get_attribute('aria-label'), flush=True)

    # The staff can have the job. Then there is no button, nothing stops, and the choice is kept for the next match.
    expect(button('Play Next Minute')).to_be_enabled()
    page.get_by_label('Timeouts', exact=True).select_option('staff')
    expect(call).to_have_count(0)
    assert page.evaluate("localStorage.getItem('hardwood-live-timeouts')") == 'staff'
    stopped = []
    play_until(lambda: stopped.append(1) or False if desk.count() else False, 60)
    assert not stopped, 'play stopped for a timeout with the staff in charge'
    assert not errors, errors
    print('the staff call them without stopping the match', flush=True)
    browser.close()
