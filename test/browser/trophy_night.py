"""Win a league title and check the ceremony: what it says, sizes, reduced motion, a cold reload, and the next season."""
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:4173')
OUT = Path(os.environ.get('SHOT_DIR', '/tmp/trophy-night'))
STAGES = ('Quarter-Finals', 'Semi-Finals', 'Final')
SEED = """let n = %d; Math.random = () => ((n = (n * 16807) %% 2147483647) - 1) / 2147483646;
crypto.getRandomValues = values => { for (let i = 0; i < values.length; i++) values[i] = Math.floor(Math.random() * 4294967295); return values; };
window.heard = []; const start = AudioBufferSourceNode.prototype.start;
AudioBufferSourceNode.prototype.start = function (...args) { heard.push(Math.round(this.buffer.duration * 10)); return start.apply(this, args); };"""


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def play_season(page):
    page.goto(URL)
    page.locator('.hd-skip').click()
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'View club offer: Glasgow Giants').click()
    button(page, 'Accept job').click()
    page.get_by_text('Simulation shortcuts', exact=True).click()
    button(page, 'Finish Regular Season').click()
    button(page, 'Open Playoffs').click(timeout=120000)
    for stage in STAGES:
        button(page, 'Simulate ' + stage).click()
    expect(page.get_by_text('Champion crowned', exact=True)).to_be_visible()


def fits(page):
    return page.locator('.trophy-night').evaluate("""night => {
      const box = night.getBoundingClientRect();
      return document.documentElement.scrollWidth <= innerWidth && [...night.querySelectorAll('.trophy-copy *, .trophy-road *, .trophy-prize *')]
        .filter(el => !el.parentElement.closest('svg')).every(el => { const own = el.getBoundingClientRect(); return own.left >= box.left - 1 && own.right <= box.right + 1; }); }""")


with sync_playwright() as playwright:
    OUT.mkdir(parents=True, exist_ok=True)
    browser = playwright.chromium.launch(args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    won = lost = None
    for seed in range(11, 41):
        if won and lost:
            break
        context = browser.new_context(viewport={'width': 1920, 'height': 1080})
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script(SEED % seed)
        play_season(page)
        champion = page.locator('.screen-heading h3').inner_text().removesuffix(' are champions')
        mine = champion == 'Glasgow Giants'
        if won if mine else lost:
            context.close()
            continue
        button(page, 'Lift the trophy' if mine else 'Go to season summary').click()
        night = page.locator('.trophy-night')
        expect(night).to_be_in_viewport()
        text = night.inner_text()
        road = night.locator('.trophy-road li')
        expect(road).to_have_count(3)
        assert [row.split('\n')[0] for row in road.all_inner_texts()] == list(STAGES)
        assert 'FINALS MVP' in text.upper() and fits(page), text
        if not mine:
            lost = seed
            assert champion.upper() in text.upper() and 'Their road to the title' in text, text
            assert 'Glasgow Giants went out in the' in text or 'did not reach the playoffs' in text, text
            expect(night.locator('.trophy-streamers')).to_have_count(0)
            expect(button(page, 'Celebrate again')).to_have_count(0)
            page.screenshot(path=str(OUT / 'another-club.png'))
            assert not errors, errors
            context.close()
            continue
        won = seed
        assert 'CHAMPIONS!' in text.upper() and 'Glasgow Giants lift the trophy.' in text and 'Your road to the title' in text, text
        assert button(page, 'Celebrate again').bounding_box()['width'] < 300
        page.wait_for_function('heard.length >= 3', timeout=8000)
        assert night.locator('.trophy-streamers i').first.evaluate('strip => getComputedStyle(strip).animationName') == 'trophy-fall'
        page.wait_for_timeout(1500)
        page.screenshot(path=str(OUT / 'champions.png'))
        expect(page.get_by_text('You won the league title. The board counts that above any wins target.', exact=True)).to_be_visible()
        # Going away and coming back shows the ceremony without cheering again. The button does cheer.
        heard = page.evaluate('heard.length')
        button(page, 'Dashboard').click()
        button(page, 'Lift the trophy').click()
        page.wait_for_timeout(2600)
        cheers = page.evaluate('heard.length')
        assert cheers - heard <= 3, (heard, cheers)
        button(page, 'Celebrate again').click()
        page.wait_for_function(f'heard.length >= {cheers} + 3', timeout=8000)
        for width, height in ((1280, 800), (1366, 768), (2560, 1440), (3440, 1440), (900, 700), (390, 844)):
            page.set_viewport_size({'width': width, 'height': height})
            page.wait_for_timeout(120)
            assert fits(page), (width, height)
            page.screenshot(path=str(OUT / f'champions-{width}.png'))
        page.set_viewport_size({'width': 1920, 'height': 1080})
        page.emulate_media(reduced_motion='reduce')
        assert night.locator('.trophy-streamers i').first.evaluate('strip => getComputedStyle(strip).animationName + getComputedStyle(strip).opacity') == 'none0'
        page.emulate_media(reduced_motion='no-preference')
        # A cold start keeps the title, the board's praise and the trophy in the cabinet.
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=30000)
        page.reload()
        button(page, 'Continue').click()
        button(page, 'Lift the trophy').click()
        assert night.inner_text() == text
        button(page, 'GM Office').click()
        button(page, 'Trophies').click()
        expect(page.locator('.office-awards figure',has_text='Season 1')).to_have_count(1)
        button(page, 'Close').click()
        # The club's name grows. What the summary promises is what the new season starts with, before and after a reload.
        button(page, 'Lift the trophy').click()
        board = page.get_by_role('article', name='Board of directors')
        promise = board.get_by_text('Club reputation rises from').inner_text()
        assert 'after winning the title and finishing' in promise and 'bigger crowds and budgets' in promise, promise
        page.once('dialog', lambda dialog: dialog.accept())
        button(page, 'Start Season 2').click()
        expect(page.get_by_text('Season 2 is ready.', exact=False)).to_be_visible()
        for _ in range(2):
            button(page, 'Board & Finance').click()
            assert board.get_by_text('Club reputation rises from').inner_text() == promise
            expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=30000)
            page.reload()
            button(page, 'Continue').click()
        assert not errors, errors
        context.close()
    assert won and lost, (won, lost)
    print(f'Trophy night: title won with seed {won}, another club\'s title with seed {lost}; road, finals MVP, sound once, board praise, '
          'seven window sizes, reduced motion, a cold reload and the reputation carried into season 2 all hold.')
    browser.close()
