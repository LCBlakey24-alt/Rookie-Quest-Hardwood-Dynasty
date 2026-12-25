"""One disposable Coach Live game. Check both shooters against the exported tape."""
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import PAD

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 980}, reduced_motion='reduce')
    page.add_init_script(PAD)
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job', 'Coach Live'):
        button(name).click()
    for _ in range(80):
        if button('View Results').count():
            break
        button('Advance to next period' if button('Advance to next period').count() else 'Play Next Minute').click()
    button('View Results').click()
    expect(button('Watch replay')).to_be_visible()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    for name in ('Continue', 'Main menu', 'Load Game'):
        button(name).click()
    with page.expect_download() as download:
        button('Export Bristol Breakers').click()
    save = json.loads(Path(download.value.path()).read_bytes())
    game = next(row for row in reversed(save['results']) if row.get('liveReplay'))
    tape = game['liveReplay']
    plays = [play for minute in tape['court']['minutes'] for play in minute['plays']]
    button('Open Bristol Breakers').click()
    button('Results').click()
    dialog = page.get_by_role('dialog', name='Match replay')
    timeline = dialog.get_by_label('Replay timeline')
    cards = page.locator('.result-scorecard details:has(.gm-game-shot-chart)')
    expect(cards).to_have_count(2)
    for i, side in enumerate(('home', 'away')):
        card = cards.nth(i)
        card.locator('summary').click()
        shooter = max(game[side + 'BoxScore'], key=lambda row: sum(line[1] for line in row.get('shooting', {}).get('spots', {}).values()))
        card.get_by_label('Shooter').select_option(shooter['playerId'])
        shots = []
        for position, play in enumerate(plays):
            a = play['action']
            if (a['kind'] in ('make', 'miss') and a['side'] == side and a['playerId'] == shooter['playerId']) or (
                    a['kind'] == 'block' and a['side'] != side and a['secondaryId'] == shooter['playerId']):
                shots.append(position)
        watch = button(f'Watch {len(shots)} shots')
        expect(watch).to_be_visible()
        if not i and os.getenv('SCREENSHOT_DIR'):
            card.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'], 'film.png'))
        watch.click()
        expect(timeline).to_have_attribute('max', str(len(shots)-1))
        for ix, position in enumerate(shots):
            if ix:
                button('Next play').click()
            expect(dialog.locator('.court-kicker')).to_contain_text(f'Play {position+1}')
            expect(dialog.locator('.shot-film-stamp')).to_contain_text(shooter['playerName'])
            expect(dialog.locator('.court-outcome p')).to_have_text(' · '.join(tape['lines'][plays[position]['index']].split(' · ')[2:]))
        page.keyboard.press('Escape')
        expect(watch).to_be_focused()
        # The last displayed marker maps to a specific attempt (makes are
        # grouped before misses). Expanding to all plays must retain that frame.
        cluster = card.locator('.gm-shot-cluster').last
        location = card.locator('.shot-film-location').last
        marker = cluster.locator('g').last
        marker.click()
        expect(dialog.get_by_label('Replay plays')).to_have_value('film')
        expect(dialog.locator('.court-notes span').first).to_have_text(location.inner_text())
        pos = int(dialog.locator('.court-kicker span').text_content().split('Play ')[1]) - 1
        spot = plays[pos]['action']['spot']
        subset = [k for k in shots if plays[k]['action']['spot'] == spot]
        assert pos == sorted(subset, key=lambda k: plays[k]['action']['kind'] != 'make')[-1]
        expect(timeline).to_have_attribute('max', str(len(subset)-1))
        dialog.get_by_label('Replay plays').select_option('all')
        expect(timeline).to_have_value(str(pos))
        page.evaluate('window.padInput(1)')
        expect(dialog).not_to_be_visible()
        location.press('Enter')
        expect(timeline).to_have_value('0')
        expect(dialog.locator('.court-kicker span')).to_contain_text(f'Play {subset[0]+1}')
        button('Close replay').click()
        expect(location).to_be_focused()
        button('Shot heatmap').click()
        card.locator('g.shot-film-spot').last.click()
        expect(timeline).to_have_attribute('max', str(len(subset)-1))
        if i and os.getenv('SCREENSHOT_DIR'):
            dialog.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'], 'film-replay.png'))
        for width in (360, 740, 1440):
            page.set_viewport_size({'width': width, 'height': 980})
            assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), width
            assert card.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), width
        button('Close replay').click()
        card.locator('summary').click()

    # From a nested match report the controller's Back button closes film only.
    page.locator('.full-box-score-list .game-report-open').first.click()
    report = page.locator('dialog.past-report')
    report.locator('details:has(.gm-game-shot-chart) > summary').last.click()
    report.locator('details[open]').get_by_label('Shooter').select_option(shooter['playerId'])
    report.locator('details[open] .shot-film-watch').click()
    expect(timeline).to_have_attribute('max', str(len(shots)-1))
    page.evaluate('window.padInput(1)')
    expect(dialog).not_to_be_visible()
    expect(report.locator('details[open] .shot-film-watch')).to_be_focused()
    button('Close report').click()

    # A later Quick Sim has no film of its own. The previous Coach Live game
    # still has its own maps and must never lend clips to the new result.
    button('Dashboard').click()
    button('Quick Sim My Next Game').click()
    button('Results').click()
    expect(page.locator('.result-scorecard .shot-film-watch')).to_have_count(0)
    # The earlier coached game is folded away under its score line until the GM opens it.
    page.locator('details.panel > summary', has_text='Last coached game').click()
    previous = page.get_by_role('article', name='Previous coached game replay')
    previous.locator('details:has(.gm-game-shot-chart) > summary').last.click()
    previous.locator('details[open]').get_by_label('Shooter').select_option(shooter['playerId'])
    watch.click()
    expect(timeline).to_have_attribute('max', str(len(shots)-1))
    button('Close replay').click()

    # Mismatched optional replay data degrades to the saved chart and text.
    tape['court']['minutes'][0]['fromHome'] += 1
    button('Main menu').click()
    button('Load Game').click()
    page.get_by_label('Import a save file').set_input_files({
        'name': 'report.json', 'mimeType': 'application/json', 'buffer': json.dumps(save).encode()})
    page.get_by_label('Career name').fill('Incomplete film')
    button('Import and continue').click()
    button('Results').click()
    cards.last.locator('summary').click()
    cards.last.get_by_label('Shooter').select_option(shooter['playerId'])
    expect(cards.last.locator('.gm-shot-cluster').first).to_be_visible()
    # In the imported career the coached game is the latest result again.
    expect(page.get_by_role('article', name='Latest live replay').locator('ol')).to_be_visible()
    expect(button('Watch replay')).to_have_count(0)
    expect(page.locator('.shot-film-watch')).to_have_count(0)
    assert not errors, errors
    browser.close()
    print('Cold save, both shot maps, exact shots, heatmap, controls, nested report, Quick Sim and invalid tape passed.')
