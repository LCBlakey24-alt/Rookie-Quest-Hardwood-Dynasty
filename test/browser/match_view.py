"""Before tip-off and during a match, a GM picks the 3D match or the 2D court, and the full match, every play or highlights. The choice is
kept, says honestly how long it takes, and never changes, skips or repeats a play. Uses disposable fictional careers.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/match_view.py"""
import os
import re
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import PAD, URL

# How far the ball has gone through its play, how long that play lasts, and whether time bends for it.
BALL = """() => { const run = document.querySelector('.court-stage [data-ball]')?.getAnimations()[0];
  if (!run) return null;
  const { progress } = run.effect.getComputedTiming(), { duration, easing } = run.effect.getTiming();
  return { progress, duration, easing: easing.split('(')[0], time: run.currentTime }; }"""
SAVED = """() => ['hardwood-court-dimension', 'hardwood-live-court-coverage', 'hardwood-live-playback-speed'].map(key => localStorage.getItem(key))"""


def open_match(page):
    page.set_default_timeout(30000)
    page.goto(URL)
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job', 'Coach Live'):
        page.get_by_role('button', name=name, exact=True).click()
    return page.locator('.match-view')


def minutes(panel, name):
    return int(re.search(r'About (\d+) min', panel.get_by_role('button', name=name).inner_text())[1])


def pause_midway(page, longer_than=1000):
    """Pauses from inside the page, in the middle of a play. A click from outside can arrive after a short play has ended."""
    page.wait_for_function('''longer => { const ball = (''' + BALL + ''')();
      if (!ball || ball.duration < longer || ball.progress < .05 || ball.progress > .5) return null;
      const pause = [...document.querySelectorAll('.live-clock-controls button')].find(node => node.textContent.trim() === 'Pause and Coach');
      pause?.click(); return pause && ball; }''', arg=longer_than, polling=30, timeout=60000)
    page.wait_for_timeout(100)
    return page.evaluate(BALL)


def seconds(clock):
    whole, _, rest = clock.rpartition(':')
    return int(whole or 0) * 60 + float(rest)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 960})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    panel = open_match(page)
    choice = lambda name: panel.get_by_role('button', name=name)
    pressed = lambda name, on=True: expect(choice(name)).to_have_attribute('aria-pressed', 'true' if on else 'false')
    stage, speed, coverage = page.locator('.court-panel .court-stage'), page.get_by_label('Playback speed'), page.get_by_label('Court coverage')

    # This machine draws in software, so the 2D court opens, and the 3D choice says it may be slow. Nothing is saved yet.
    pressed('2D Court'); pressed('3D Court', False); pressed('Highlights'); pressed('Every play', False)
    expect(choice('3D Court')).to_contain_text('may be slow')
    expect(speed).to_have_value('Medium')
    assert page.evaluate(SAVED) == [None, None, None]
    quick = minutes(panel, 'Every play'), minutes(panel, 'Highlights')
    assert quick[0] > quick[1] * 2, quick

    # The 3D match brings real time with it for someone who never picked a speed. The switch above the court agrees.
    choice('3D Court').click()
    expect(stage).to_have_attribute('data-dimension', '3d', timeout=60000)
    pressed('3D Court'); pressed('2D Court', False)
    expect(stage.get_by_role('button', name='3D Court')).to_have_attribute('aria-pressed', 'true')
    expect(speed).to_have_value('Real time')
    real = minutes(panel, 'Every play'), minutes(panel, 'Highlights')
    assert real[0] > quick[0] * 1.6 and 15 < real[0] < 40, (quick, real)
    choice('Every play').click()
    pressed('Every play'); pressed('Highlights', False)
    expect(coverage).to_have_value('all')
    coverage.select_option('highlights')
    pressed('Highlights')
    # The full match is as long as the game and its whistles, longer than every play in a row.
    assert minutes(panel, 'Full match') > real[0] * 1.15 and 40 < minutes(panel, 'Full match') < 60
    # The keyboard reaches and changes the same choices.
    choice('Every play').focus()
    page.keyboard.press('Enter')
    expect(coverage).to_have_value('all')
    assert page.evaluate(SAVED) == ['3d', 'all', None]

    # Real time: every play lasts as long as its players need, and the match starts with the choice out of the way.
    button('Tip Off').click()
    expect(panel).to_have_count(0)
    held = ball = pause_midway(page)
    # Over 1,857 recorded plays half took under 6.4 seconds and none more than 14.3.
    assert ball['easing'] == 'linear' and 1000 < ball['duration'] < 16000, ball
    assert abs(ball['progress'] - ball['time'] / ball['duration']) > .0001, 'time does not bend: ' + str(ball)
    score = page.locator('.broadcast-board').inner_text()
    # Changing the speed or the view keeps the very same moment of the play.
    for change in (lambda: speed.select_option('Fast'), lambda: speed.select_option('Real time'), lambda: stage.get_by_role('button', name='2D Court').click(),
                   lambda: speed.select_option('Slow'), lambda: speed.select_option('Real time'), lambda: stage.get_by_role('button', name='3D Court').click()):
        change()
        page.wait_for_timeout(150)
        now = page.evaluate(BALL)
        assert now and abs(now['progress'] - held['progress']) < .004, (held, now)
        assert page.locator('.broadcast-board').inner_text() == score
    expect(stage).to_have_attribute('data-dimension', '3d', timeout=60000)
    # Play on: the play ends once, in the time that was left, and its line arrives once.
    left = held['duration'] - held['time']
    before = page.locator('.live-feed li').count()
    # The page notes the press itself, because a busy machine can be slow to tell this script about it.
    page.evaluate("addEventListener('click', () => { window.pressedAt = performance.now(); }, { capture: true, once: true })")
    button('Resume Play').click()
    page.wait_for_function("document.querySelectorAll('.live-feed li').length > " + str(before))
    taken = page.evaluate('performance.now() - window.pressedAt')
    assert taken > left * .75, f'{left:.0f} ms were left, and the play ended after {taken:.0f} ms'
    speed.select_option('Fast')
    coverage.select_option('highlights')
    page.wait_for_function("document.querySelectorAll('.live-feed li').length > " + str(before + 6))
    # Commas in the feed would hide a repeat, so compare whole lines.
    lines = page.locator('.live-feed li').all_inner_texts()
    assert len(lines) == len(set(lines)), 'A play was told twice'
    button('Pause and Coach').click()
    page.wait_for_timeout(1500)

    # The full match, with the clock running. Changing to it in the middle of a play keeps the very same moment.
    speed.select_option('Real time')
    coverage.select_option('all')
    button('Resume Play').click()
    held = pause_midway(page, 2000)
    coverage.select_option('match')
    page.wait_for_timeout(200)
    now = page.evaluate(BALL)
    # Its length changes to that trip's share of the game clock, usually longer and never more than a twentieth shorter.
    assert abs(now['progress'] - held['progress']) < .004 and now['duration'] > held['duration'] * .9, (held, now)
    assert page.evaluate(SAVED)[1] == 'match'
    expect(speed.locator('option:checked')).to_have_text('Real time')
    expect(speed).to_contain_text('4× real time')
    button('Resume Play').click()
    # Every reading of the clock, from the page itself: it never goes back, not even for one frame.
    page.evaluate('''() => { window.readings = []; new MutationObserver(() => { const now = document.querySelector('.running-clock')?.textContent;
      if (now && now !== window.readings.at(-1)?.clock) window.readings.push({ clock: now, at: performance.now() }); }).observe(document.querySelector('.broadcast-board'), { subtree: true, childList: true, characterData: true }); }''')
    # A trip that has only just started says who has the ball and not who will shoot. The clock ticks as fast as time does.
    page.wait_for_function('(' + BALL + ')()?.duration > 8000 && (' + BALL + ')().progress < .2')
    stamp = "() => ({ clock: document.querySelector('.running-clock').textContent, at: performance.now(), feature: document.querySelector('.court-feature').innerText, lines: document.querySelectorAll('.live-feed li').length })"
    first = page.evaluate(stamp)
    assert 'IN POSSESSION' in first['feature'].upper(), first
    # Until then the last finished play stays beside the court, named as the last one, with the play that was called.
    assert first['feature'].upper().startswith('LAST PLAY') and page.locator('.court-now').count() == 1, first
    assert page.locator('.court-strip [data-active=true]').count() == 0
    page.wait_for_timeout(3000)
    later = page.evaluate(stamp)
    # Timed by the page as each reading appears, because a busy machine can answer this script late.
    shown = [reading for reading in page.evaluate('window.readings') if first['at'] <= reading['at'] <= later['at']]
    ticked, passed = seconds(shown[0]['clock']) - seconds(shown[-1]['clock']), (shown[-1]['at'] - shown[0]['at']) / 1000
    assert first['lines'] == later['lines'] and ticked >= 1 and abs(ticked - passed) < 1.3, (first, later, shown)
    button('Pause and Coach').click()
    stopped = page.evaluate(stamp)['clock']
    page.wait_for_timeout(1200)
    assert page.evaluate(stamp)['clock'] == stopped, 'the clock stops with the match'
    button('Resume Play').click()
    page.wait_for_function("document.querySelectorAll('.live-feed li').length > " + str(later['lines']), timeout=40000)
    button('Pause and Coach').click()
    # The line of a play carries the time it ended, and the clock has not gone back.
    told = re.search(r'Q\d · ([\d:.]+)', page.locator('.live-feed li').first.inner_text())[1]
    assert seconds(told) <= seconds(stopped) and seconds(page.evaluate(stamp)['clock']) <= seconds(told), (told, stopped)
    readings = [seconds(reading['clock']) for reading in page.evaluate('window.readings')]
    assert len(readings) > 6 and readings == sorted(readings, reverse=True), readings
    page.wait_for_timeout(1500)
    coverage.select_option('highlights')
    speed.select_option('Fast')
    page.wait_for_timeout(300)

    # The choices are still there after closing the game.
    page.reload()
    expect(page.get_by_role('button', name='Continue').first).to_be_visible(timeout=60000)
    assert page.evaluate(SAVED) == ['3d', 'highlights', 'Fast']
    assert not errors, errors
    page.close()

    # On a phone, a small window, a TV and with large text, every choice is whole and nothing runs off the side.
    for width, height, layout in ((390, 844, 'Normal'), (740, 900, 'Normal'), (1280, 800, 'TV'), (1920, 1080, 'Compact')):
        page = browser.new_page(viewport={'width': width, 'height': height})
        page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
        panel = open_match(page)
        for picture in panel.get_by_role('button').all():
            seen = picture.evaluate('node => [node.scrollWidth - node.clientWidth, node.scrollHeight - node.clientHeight, node.offsetHeight]')
            assert seen[0] <= 0 and seen[1] <= 0 and seen[2] >= 44, (width, layout, seen)
        assert page.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0, (width, layout)
        page.close()

    # A controller can make every choice too.
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    page.add_init_script(PAD)
    panel = open_match(page)
    panel.get_by_role('button', name='Every play').focus()
    page.evaluate('window.padInput(0)')
    expect(page.get_by_label('Court coverage')).to_have_value('all')
    page.close()

    # Reduced motion says what will happen instead of promising movement.
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    panel = open_match(page)
    expect(panel).to_contain_text('Reduced motion is on')
    assert 'About' not in panel.inner_text()
    page.close()
    browser.close()
    print('Match view: 2D or 3D, full match, every play or highlights, real time, running clock, changes mid-play, keyboard, controller, four sizes, reload and reduced motion passed.')
