"""A screen that cannot be drawn must not leave a blank window. Breaks number formatting in a
disposable fictional career, opens a page that needs it, and checks the recovery screen: what
it says, that a pad can use it, that Restart returns to the menu, and that Continue opens the
same career. Run against a built preview:
GAME_URL=http://127.0.0.1:4173 python test/browser/crash_screen.py"""
import os
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import AUDIT, PAD, URL

A, RIGHT = 0, 15
FAULT = """() => {
  const fail = function () { throw new Error('Test fault: number display'); };
  Number.prototype.toLocaleString = fail;
  Intl.NumberFormat.prototype.format = fail;
}"""


def recovery(browser, width, height, layout):
    context = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce',
                                  permissions=['clipboard-read', 'clipboard-write'])
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD)
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    page.goto(URL)
    hit = lambda button: page.evaluate('button => window.padInput(button)', button)

    page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
    page.get_by_role('button', name='View club offer: Bristol Breakers', exact=True).click()
    page.get_by_label('Career name', exact=True).fill('Recovery Test Career')
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.locator('[data-opening-decision]')).to_be_visible()
    nav = page.get_by_role('navigation', name='Main navigation')

    # The fault: every formatted number now throws while the next page is drawn.
    page.evaluate(FAULT)
    nav.get_by_role('button', name='Board & Finance', exact=True).click()
    crash = page.locator('main.hd-crash')
    expect(crash).to_be_visible()
    expect(crash.get_by_role('heading', level=1)).to_have_text('This screen hit a problem')
    expect(page.locator('.sidebar')).to_have_count(0)
    expect(crash).to_contain_text('wrote nothing to your career')
    expect(crash).to_contain_text('Recover previous checkpoint')
    # A browser build has no desktop to quit to and no saves folder.
    expect(crash.get_by_role('button')).to_have_text(['Restart Game', 'Report', 'Copy Problem Report'])

    # It fits the screen, the main action is focused, and a pad reaches every control.
    box = page.locator('.hd-crash-card').bounding_box()
    assert box and box['x'] >= 0 and box['y'] >= 0 and box['x'] + box['width'] <= width and box['y'] + box['height'] <= height, box
    restart = page.locator('#hd-crash-restart')
    expect(restart).to_be_focused()
    result = page.evaluate(AUDIT, 'main.hd-crash')
    assert result['count'] == 3 and not result['unreachable'], result
    if os.environ.get('SCREENSHOT_DIR'):
        restart.focus()
        page.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'], f'recovery-screen-{width}x{height}-{layout.lower()}.png'))

    # The report names the fault and the build, and carries nothing about the career.
    restart.focus()
    hit(RIGHT)
    expect(page.locator('#hd-crash-copy')).to_be_focused()
    hit(A)
    expect(crash.get_by_role('status')).to_have_text('Problem report copied.')
    report = page.evaluate('navigator.clipboard.readText()')
    assert report.startswith('Hardwood Champions problem report\n'), report
    assert 'Build: Web build' in report and 'Problem: Error: Test fault: number display' in report, report
    assert f'Window: {width}x{height}, density-{layout.lower()}' in report, report
    assert 'Recovery Test Career' not in report and 'Bristol' not in report, report
    crash.locator('summary').click()
    expect(crash.locator('pre')).to_contain_text('Test fault: number display')

    # Restart by pad: back at the menu with the fault gone, and Continue opens the same career.
    restart.focus()
    with page.expect_navigation():
        # The page reloads under the press, so do not wait for the press to report back.
        page.evaluate('button => { void window.padInput(button); }', A)
    expect(page.locator('#hd-title-new')).to_be_visible()
    expect(crash).to_have_count(0)
    page.get_by_role('button', name='Continue', exact=True).click()
    expect(page.locator('.sidebar')).to_be_visible()
    expect(page.locator('[data-opening-decision]')).to_be_visible()
    nav.get_by_role('button', name='Board & Finance', exact=True).click()
    expect(nav.get_by_role('button', name='Board & Finance', exact=True)).to_have_attribute('aria-current', 'page')
    expect(page.get_by_role('button', name='Preview fan reaction', exact=True)).to_be_visible()
    expect(crash).to_have_count(0)
    assert not errors, errors
    context.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        recovery(browser, 1280, 800, 'TV')
        recovery(browser, 1920, 1080, 'Compact')
        browser.close()
    print('Recovery screen: shown instead of a blank window, usable by pad, report copied, Restart and Continue reopen the career.')
