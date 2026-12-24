"""Reach the live coaching controls through the GM dashboard on phones and TVs, including enlarged text."""
import os

from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def inside_window(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Unexpected page-wide horizontal scrolling'


def focus_is_uncovered(control):
    assert control.evaluate("""element => {
      const r = element.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(hit && (element === hit || element.contains(hit)));
    }"""), 'A fixed panel covers the focused control'


def exercise(browser, width, height, density, text_size):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))
    button(page, 'Settings').click()
    button(page, density).click()
    page.get_by_role('combobox', name='Text size', exact=True).select_option(str(text_size))
    button(page, 'Back to main menu').click()
    button(page, 'New GM Career').click()
    button(page, 'View club offer: Bristol Breakers').click()
    button(page, 'Accept job').click()

    calendar = page.get_by_role('region', name='Club calendar')
    expect(calendar.locator('li')).to_have_count(7)
    expect(calendar.locator('[aria-current="date"]')).to_contain_text('Today')
    expect(calendar.locator('[aria-current="date"]')).to_be_in_viewport()
    days = calendar.get_by_role('list')
    if days.evaluate('el => el.scrollWidth > el.clientWidth'):
        days.focus()
        page.keyboard.press('ArrowRight')
        expect(days).to_be_focused()
        assert days.evaluate('el => el.scrollLeft > 0')
        page.keyboard.press('ArrowLeft')
        assert days.evaluate('el => el.scrollLeft < 1')
        page.keyboard.press('Tab')
        expect(days).not_to_be_focused()
    inside_window(page)
    # A calendar taller than the viewport used to intercept this click in TV layout at 200%.
    button(page, 'Coach Live').click()
    board = page.get_by_role('region', name='Live score', exact=True)
    expect(board).to_be_visible()
    clock = board.locator('[aria-label$="on the game clock"]')
    expect(clock).to_be_visible()
    assert clock.evaluate("""el => {
      const column = el.parentElement.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const time = range.getBoundingClientRect();
      return time.left >= column.left - 1 && time.right <= column.right + 1;
    }"""), 'Game clock text overlaps a team score column'
    inside_window(page)
    # Check actual button actionability, including the sticky scoreboard's hit area.
    button(page, 'Tip Off').click(trial=True)
    tactics = page.get_by_role('link', name='tactics', exact=True)
    tactics.focus()
    tactics.press('Enter')
    pace = page.get_by_role('combobox', name='Pace', exact=True)
    page.keyboard.press('Tab')
    expect(page.get_by_role('combobox', name='Timeouts', exact=True)).to_be_focused()
    page.keyboard.press('Tab')
    expect(pace).to_be_focused()
    focus_is_uncovered(pace)
    assert not errors, errors
    print(f'{width}×{height}, {density}, {text_size}% text: dashboard, live score and coaching controls reachable.', flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for settings in [(360, 800, 'Compact', 200), (390, 844, 'Compact', 100),
                     (1280, 720, 'TV', 200), (1920, 1080, 'TV', 100)]:
        exercise(browser, *settings)
    browser.close()
