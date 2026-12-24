"""Replay one exported Bristol fixture at every speed and compare it with Quick Sim."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def button(page, label):
    return page.get_by_role('button', name=label, exact=True)


def exported(page, name):
    with page.expect_download() as download:
        button(page, name).click()
    return Path(download.value.path()).read_bytes()


def open_slots(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    if button(page, 'Career menu').is_visible() and not button(page, 'Main menu').is_visible():
        button(page, 'Career menu').click()
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),
                                  args=['--no-sandbox', '--no-zygote'])
    url = os.environ.get('GAME_URL', 'http://127.0.0.1:4173/')
    seed_page = browser.new_page()
    seed_page.goto(url)
    button(seed_page, 'New GM Career').click()
    button(seed_page, 'View club offer: Bristol Breakers').click()
    button(seed_page, 'Accept job').click()
    open_slots(seed_page)
    seed = exported(seed_page, 'Export Bristol Breakers')
    seed_page.close()
    expected = None
    expected_replay = None
    for mode in ['Quick Sim', 'Slow', 'Medium', 'Fast']:
        page = browser.new_page(viewport={'width': 390 if mode == 'Slow' else 1280, 'height': 844},
                                reduced_motion='reduce' if mode == 'Medium' else 'no-preference')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url)
        button(page, 'Load Game').click()
        page.get_by_label('Import a save file').set_input_files({
            'name': 'bristol.json', 'mimeType': 'application/json', 'buffer': seed})
        page.get_by_label('Career name').fill('Fixture comparison')
        button(page, 'Import and continue').click()
        if mode == 'Quick Sim':
            button(page, 'Quick Sim My Next Game').click()
        else:
            button(page, 'Coach Live').click()
            board = page.get_by_role('region', name='Live score')
            expect(board.get_by_role('heading', name='Q1', exact=True)).to_be_visible()
            expect(board).to_contain_text('10:00')
            periods = page.get_by_role('table', name='Score by period')
            period_rows = periods.locator('tbody tr')
            expect(period_rows).to_have_count(4)
            expect(period_rows.nth(1).locator('td')).to_have_text(['—', '—'])
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.get_by_label('Playback speed').select_option(mode)
            coverage = page.get_by_label('Court coverage')
            expect(coverage).to_have_value('highlights')
            if mode == 'Fast':
                coverage.select_option('all')
            page.clock.install()
            if mode == 'Slow':
                button(page, 'Play Next Minute').click()
                page.clock.run_for(710)
                button(page, 'Pause and Coach').click()
                paused = board.inner_text()
                scores = board.locator('.broadcast-team > strong').all_text_contents()
                expect(period_rows.first.locator('td')).to_have_text(scores)
                feed = page.get_by_role('region', name='Play by play')
                paused_feed = feed.inner_text()
                expect(button(page, 'Finish this minute')).to_be_visible()
                expect(page.get_by_label('Slot 1', exact=True)).to_be_enabled()
                expect(page.get_by_label('Pace', exact=True)).to_be_enabled()
                page.clock.run_for(8000)
                assert board.inner_text() == paused and feed.inner_text() == paused_feed
                page.get_by_role('link', name='tactics', exact=True).click()
                assert page.evaluate("document.activeElement.id === 'live-tactics'")
                clock_box = board.bounding_box()
                assert 0 <= clock_box['y'] < 100
                button(page, 'Resume Play').click()
            else:
                button(page, 'Tip Off').click()
            for _ in range(1800):
                final = button(page, 'View Results')
                if final.is_visible():
                    break
                # The other coach may stop the game. Play goes on when you say so.
                if button(page, 'Back to Play').count():
                    button(page, 'Back to Play').click()
                next_period = page.get_by_role('button', name='Start ', exact=False)
                if next_period.count():
                    expect(page.get_by_role('status').filter(has_text='complete · Set the lineup')).to_be_visible()
                    expect(page.get_by_label('Pace', exact=True)).to_be_enabled()
                    next_period.click()
                page.clock.run_for(3000)
            expect(final).to_be_visible()
            last_score = [int(score) for score in board.locator('.broadcast-team > strong').all_text_contents()]
            totals = period_rows.evaluate_all("""rows => rows.reduce((totals, row) => {
                const cells = row.querySelectorAll('td');
                return totals.map((n, i) => n + Number(cells[i].textContent));
            }, [0, 0])""")
            assert totals == last_score
            final.click()
        open_slots(page)
        data = json.loads(exported(page, 'Export Fixture comparison'))
        results = [row for row in data['results'] if data['selectedTeamId'] in (row['homeTeamId'], row['awayTeamId'])]
        assert len(results) == 1
        game = results[0]
        fields = ['homeTeamId', 'awayTeamId', 'homeScore', 'awayScore', 'quarterScores', 'homeBoxScore', 'awayBoxScore']
        outcome = {field: game[field] for field in fields}
        if expected is None:
            expected = outcome
        assert outcome == expected, mode
        if mode != 'Quick Sim':
            replay = game['liveReplay']['lines']
            assert replay
            if expected_replay is None:
                expected_replay = replay
            assert replay == expected_replay
        assert not errors, errors
        print(f"{mode}: {game['homeScore']}–{game['awayScore']}", flush=True)
        page.close()
    browser.close()
