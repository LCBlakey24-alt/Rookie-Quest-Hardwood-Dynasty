"""One disposable live fixture. The replay must never advance the actual game."""
import os
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import AUDIT, PAD

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 960})
    page.set_default_timeout(20000)
    page.add_init_script(PAD)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    for item in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job', 'Coach Live'):
        button(item).click()
    court = page.get_by_role('region', name='Tactical court', exact=True)
    expect(court.locator('[data-runner]')).to_have_count(10)
    camera = court.get_by_label('Court camera')
    expect(camera).to_have_value('broadcast')
    camera.select_option('corner')
    expect(court.locator('.court-broadcast')).to_have_attribute('data-camera','corner')
    expect(court.locator('[data-bench][data-response=rest]')).to_have_count(2)
    expect(button('Instant replay')).to_be_disabled()
    coverage = page.get_by_label('Court coverage')
    expect(coverage).to_have_value('highlights')
    button('Make substitution').click()
    expect(button('Confirm substitution')).to_be_disabled()
    page.keyboard.press('Escape')
    expect(button('Make substitution')).to_be_focused()
    button('Make substitution').click()
    page.evaluate('window.padInput(1)')
    expect(button('Make substitution')).to_be_focused()
    button('Make substitution').click()
    replacement = page.get_by_role('group', name='Player to bring on').locator('button:enabled').first
    name = replacement.locator('strong').inner_text()
    replacement.click()
    button('Confirm substitution').click()
    expect(court.locator('.court-subs-bar')).to_contain_text(name)
    expect(page.get_by_label('Slot 1', exact=True).locator('option:checked')).to_contain_text(name)
    page.get_by_label('Playback speed').select_option('Medium')
    button('Tip Off').click()
    expect(button('Make substitution')).to_be_disabled()
    expect(button('Instant replay')).to_be_enabled(timeout=15000)
    expect(court.locator('.court-identity')).to_contain_text(name)
    page.wait_for_function("""() => document.querySelector('.court-stage [data-ball]').getAnimations().some(a => a.playState === 'running')""")
    ball = court.locator('[data-ball]')
    transform = 'node => getComputedStyle(node).transform'
    first = ball.evaluate(transform)
    page.wait_for_timeout(175)
    assert first != ball.evaluate(transform), 'Animated ball never moved'
    button('Instant replay').click()
    dialog = page.get_by_role('dialog', name='Match replay')
    expect(dialog).to_be_visible()
    clips = page.get_by_label('Replay plays')
    expect(clips).to_have_value('highlights')
    expect(dialog.locator('[data-runner]')).to_have_count(10)
    score = page.locator('.broadcast-board')
    frozen = score.inner_text()
    timeline = page.get_by_label('Replay timeline')
    total = int(timeline.get_attribute('max'))
    assert total + 1 <= page.locator('.broadcast-feed li').count(), 'Replay leaked a future play'
    button('Pause replay').click()
    # Pausing even the last play must allow resuming, not rewind the replay.
    expect(button('Play replay')).to_be_visible()
    replay_camera = dialog.get_by_label('Court camera')
    # Live analysis chose Corner, but the opening venue has only the main
    # recording feed. An uninstalled camera cannot become a replay angle.
    expect(replay_camera).to_have_value('broadcast')
    expect(replay_camera.locator('option[value=corner]')).to_have_count(0)
    replay_camera.select_option('tactical')
    expect(dialog.locator('.court-broadcast')).to_have_attribute('data-camera','tactical')
    expect(dialog.locator('[data-bench][data-response=rest]')).to_have_count(2)
    expect(dialog.locator('[data-celebration]')).to_have_count(0)
    page.get_by_label('Replay speed').select_option('0.5')
    dialog.get_by_role('button',name='Follow ball').click()
    expect(dialog.get_by_role('button',name='Follow ball')).to_have_attribute('aria-pressed','true')
    page.wait_for_timeout(1300)
    # Zoom and speed changes must retain the same paused tracking timeline.
    lens = dialog.locator('.court-lens > svg')
    tracking = """el => el.getAnimations().find(a =>
        a.effect.getKeyframes().some(k => k.transformOrigin))?.playState"""
    assert lens.evaluate(tracking) == 'paused'
    assert frozen == score.inner_text()
    assert int(timeline.get_attribute('max')) == total
    button('Play replay').click()
    expect(button('Pause replay')).to_be_visible()
    assert lens.evaluate(tracking) == 'running'
    button('Back to match').click()
    expect(button('Instant replay')).to_be_focused()
    assert score.inner_text() == frozen
    expect(court.locator('.court-subs-bar')).to_contain_text('Finish this minute')
    # A different coverage setting must not replay the held shot, advance
    # the live score or reveal its result in the player card.
    stage = court.locator('.court-stage')
    expect(stage).to_have_attribute('data-phase','playing')
    expect(stage.locator('.court-kicker b')).to_have_count(0)
    page.wait_for_timeout(120)
    held = ball.evaluate(transform)
    coverage.select_option('all')
    page.wait_for_timeout(240)
    assert score.inner_text() == frozen
    assert held == ball.evaluate(transform), 'Coverage change moved a paused ball'
    page.emulate_media(reduced_motion='reduce')
    expect(button('Make substitution')).to_be_enabled()
    expect(court.locator('.court-feature h2')).not_to_have_text('Ready for tip-off')
    assert ball.evaluate('node => !node.getAnimations().length')
    assert not court.locator('.court-lens > svg').evaluate(tracking)
    assert not court.locator('[data-lift]').evaluate_all('nodes => nodes.some(el => el.getAnimations().length)')
    assert name in page.locator('.broadcast-feed').inner_text()
    button('Restore auto').click()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    expect(coverage).to_have_value('all')
    expect(camera).to_have_value('tactical')
    camera.select_option('broadcast')
    coverage.select_option('highlights')
    expect(button('Instant replay')).to_be_enabled()
    for _ in range(80):
        if button('View Results').count():
            break
        button('Advance to next period' if button('Advance to next period').count() else 'Play Next Minute').click()
    final = page.locator('.broadcast-team > strong').all_text_contents()
    button('View Results').click()
    button('Watch replay').click()
    expect(dialog.locator('.court-lens > svg')).to_be_visible()
    assert dialog.locator('.court-lens > svg').bounding_box()['height'] > 250
    expect(clips).to_have_value('highlights')
    timeline.press('End')
    assert dialog.locator('.court-hud b').all_text_contents() == final
    reel = int(timeline.get_attribute('max')) + 1
    clips.select_option('all')
    full = int(timeline.get_attribute('max')) + 1
    assert 0 < reel < full, (reel, full)
    timeline.press('End')
    assert dialog.locator('.court-hud b').all_text_contents() == final
    button('Previous play').click()
    button('Next play').click()
    page.get_by_label('Replay plays').select_option('scores')
    expect(dialog.locator('.court-kicker')).to_contain_text('PT')
    # Every basket gets one correct bench. A three has an individual
    # signature, even when seeking a still with reduced motion enabled.
    expect(dialog.locator('[data-bench]:not([data-response=rest])')).to_have_count(1)
    timeline.press('Home')
    for _ in range(int(timeline.get_attribute('max'))):
        if dialog.locator('[data-celebration]').count():
            break
        button('Next play').click()
    expect(dialog.locator('[data-celebration]')).to_have_count(1)
    expect(dialog.locator('[data-response=rise]')).to_have_count(1)
    expect(dialog.locator('.court-stage[data-reacting]')).to_have_count(0)
    assert not dialog.locator('.court-benches').evaluate('node => node.getAnimations({subtree:true}).length')
    page.get_by_label('Replay plays').select_option('1')
    expect(dialog.locator('.court-kicker')).to_contain_text('Q2')
    for width in (360, 740, 1280):
        page.set_viewport_size({'width':width, 'height':800})
        assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), width
    button('Close replay').click()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    for item in ('Continue', 'GM Office', 'Club TV', 'Watch replay'):
        button(item).click()
    timeline.press('End')
    assert dialog.locator('.court-hud b').all_text_contents() == final
    # A opens timeline editing, D-pad seeks, B cancels the seek and B closes
    # only the topmost dialog. Club TV must remain open underneath.
    last = int(timeline.input_value())
    for key in (0, 14):
        page.evaluate('window.padInput(' + str(key) + ')')
    expect(timeline).to_have_value(str(last - 1))
    page.evaluate('window.padInput(1)')
    expect(timeline).to_have_value(str(last))
    button('Previous play').click()
    result = page.evaluate(AUDIT, 'dialog.court-replay')
    assert result['count'] >= 8 and not result['unreachable'], result
    page.evaluate('window.padInput(1)')
    expect(dialog).not_to_be_visible()
    expect(page.get_by_role('dialog', name='Club TV')).to_be_visible()
    assert not errors, errors
    print('Substitution, motion, live pause, instant replay, resume save, final, filters and Club TV passed.', final)
    browser.close()
