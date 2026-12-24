"""Pad-only pass over the match screens: live coaching and the half-time decision.
Uses disposable fictional careers.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/gm_controller_match.py"""
import os
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import AUDIT, PAD, URL

A, B, Y, RB, UP, DOWN, LEFT, RIGHT = 0, 1, 3, 5, 12, 13, 14, 15
PROMPTS = "[...document.querySelectorAll('.hd-prompt-bar > span')].filter(s => s.getClientRects().length).map(s => s.textContent)"


def career(browser, width, height, layout):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD)
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    page.goto(URL)
    for name in ('New GM Career', 'View club offer: Bristol Breakers', 'Accept job'):
        page.get_by_role('button', name=name, exact=True).click()
    expect(page.locator('[data-opening-decision]')).to_be_visible()
    hit = lambda button: page.evaluate('button => window.padInput(button)', button)

    def reach(target, press, limit=6):
        for _ in range(limit):
            if target.evaluate('el => el === document.activeElement'):
                break
            hit(press)
        expect(target).to_be_focused()

    # Match day by pad: RB to the page, down to the match buttons.
    hit(RB)
    reach(page.get_by_role('button', name='Coach Live', exact=True), DOWN)
    return page, errors, hit, reach


def live(browser, width, height, layout):
    page, errors, hit, reach = career(browser, width, height, layout)
    hit(A)
    expect(page.locator('main.live-coaching-page')).to_be_visible()
    # Only the prompts that do something here are shown.
    assert page.evaluate(PROMPTS) == ['Select', 'Play / Pause', 'Actions', 'Scroll'], page.evaluate(PROMPTS)
    assert page.evaluate('''() => {
        const content = document.querySelector('.live-match-workspace').getBoundingClientRect();
        const prompts = document.querySelector('.hd-prompt-bar').getBoundingClientRect();
        return content.bottom <= prompts.top && prompts.bottom <= window.innerHeight;
    }'''), 'Controller prompts must not overlap the live match scroll area.'
    # The button that opened this screen is gone; the first press lands on the main action.
    main = page.locator('[data-controller-primary]')
    hit(DOWN)
    expect(main).to_be_focused()
    expect(main).to_have_text('Tip Off')
    state = page.locator('.broadcast-state')
    # Y plays and pauses from anywhere on the screen.
    hit(Y)
    expect(state).to_have_text('Playing')
    expect(main).to_have_text('Pause and Coach')
    expect(main).to_be_focused()
    hit(Y)
    expect(state).to_have_text('Paused')
    # Losing the pad during play pauses the match and says so; plugging it back in clears the notice.
    hit(Y)
    expect(state).to_have_text('Playing')
    page.evaluate('window.padConnected(false)')
    expect(state).to_have_text('Paused')
    expect(page.locator('body')).to_have_attribute('data-controller-lost', 'paused')
    notice = "getComputedStyle(document.body, '::after').content"
    assert 'Controller disconnected' in page.evaluate(notice), page.evaluate(notice)
    page.evaluate('window.padConnected(true)')
    expect(page.locator('body')).not_to_have_attribute('data-controller-lost', 'paused')
    hit(Y)
    expect(state).to_have_text('Playing')
    hit(Y)
    expect(state).to_have_text('Paused')
    expect(main).to_be_focused()
    # Sideways along the control row, past the timeout button, then a console-style dropdown for playback speed.
    hit(RIGHT)
    hit(RIGHT)
    expect(page.locator('.timeout-button')).to_be_focused()
    hit(RIGHT)
    speed = page.get_by_label('Playback speed')
    expect(speed).to_be_focused()
    before = speed.input_value()
    hit(A)
    hit(DOWN)
    expect(speed).not_to_have_value(before)
    hit(B)
    expect(speed).to_have_value(before)
    hit(UP)
    expect(speed).not_to_be_focused()
    hit(RB)
    expect(main).to_be_focused()
    result = page.evaluate(AUDIT, 'main')
    assert result['count'] >= 15 and not result['unreachable'], result
    assert not errors, errors
    page.close()
    return result['count']


def half_time(browser, width, height, layout):
    page, errors, hit, reach = career(browser, width, height, layout)
    reach(page.get_by_role('button', name='Sim to Half-Time', exact=True), RIGHT, 2)
    hit(A)
    expect(page.get_by_role('heading', name='Half-time', exact=True)).to_be_visible()
    assert page.evaluate(PROMPTS) == ['Select', 'Continue', 'Actions', 'Scroll'], page.evaluate(PROMPTS)
    keep = page.get_by_role('button', name='Keep Plan', exact=True)
    hit(DOWN)
    hit(Y)
    expect(keep).to_be_focused()
    result = page.evaluate(AUDIT, 'main')
    assert result['count'] >= 4 and not result['unreachable'], result
    # RB (Actions) comes back to the main choice from anywhere on the page.
    hit(RB)
    expect(keep).to_be_focused()
    hit(Y)
    hit(A)
    # Back in the front office with the result on record.
    expect(page.locator('main.app-shell')).to_be_visible()
    expect(page.locator('.gm-club-record')).to_contain_text('1')
    assert not errors, errors
    page.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    for size in ((1280, 800, 'TV'), (1920, 1080, 'Compact')):
        controls = live(browser, *size)
        half_time(browser, *size)
        print(f'{size[0]}×{size[1]} {size[2]} layout: live match by pad (Tip Off, Y play/pause, pause on pad disconnect, speed dropdown, all {controls} controls '
              f'reachable) and half-time Keep Plan passed.', flush=True)
    browser.close()
