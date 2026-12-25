"""Ultrawide monitors: career pages sit in a centred column instead of stretching tables across
the whole screen, the sidebar stays at the edge, and nothing overflows sideways. Ordinary
1080p and 1440p widths are unchanged. Uses a disposable fictional career.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/ultrawide_layout.py"""
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import URL

PAGES = ['Dashboard', 'Inbox', 'Roster', 'Tactics', 'Board & Finance', 'Staff', 'Schedule', 'League']
BOXES = """() => {
  const box = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; };
  return { sidebar: box('.sidebar'), content: box('.app-shell > .content-area'), rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
    view: innerWidth, scroll: document.documentElement.scrollWidth };
}"""


def career(browser, width, height, layout):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    page.goto(URL)
    page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
    page.get_by_role('button', name='View club offer: Bristol Breakers', exact=True).click()
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.locator('[data-opening-decision]')).to_be_visible()
    return page, errors


def check(browser, width, height, layout, capped):
    page, errors = career(browser, width, height, layout)
    nav = page.get_by_role('navigation', name='Main navigation')
    for name in PAGES:
        nav.get_by_role('button', name=name, exact=True).click()
        expect(nav.get_by_role('button', name=name, exact=True)).to_have_attribute('aria-current', 'page')
        b = page.evaluate(BOXES)
        where = f'{name} at {width}x{height} {layout}: {b}'
        assert b['scroll'] <= b['view'], 'sideways overflow on ' + where
        assert b['sidebar']['left'] == 0, 'the sidebar left the screen edge on ' + where
        room = b['view'] - b['sidebar']['right']
        if capped:
            assert abs(b['content']['width'] - 146 * b['rem']) <= 1, 'content is not capped on ' + where
            left, right = b['content']['left'] - b['sidebar']['right'], b['view'] - b['content']['right']
            # The page scrollbar takes its width from the right-hand gap.
            assert left > 100 and abs(left - right) <= 20, 'content is not centred on ' + where
        else:
            assert abs(b['content']['width'] - room) <= 20, 'content does not fill the screen on ' + where
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        check(browser, 2580, 1080, 'Compact', capped=True)    # 3440x1440 at the desktop build's automatic 133%
        check(browser, 3440, 1440, 'Compact', capped=True)    # the same monitor in a browser at 100%
        check(browser, 1920, 1080, 'Compact', capped=False)
        check(browser, 2560, 1080, 'TV', capped=False)        # large TV text needs the room
        browser.close()
    print('Ultrawide: career pages are centred and capped past 2200 px wide; 1080p and the TV layout still fill the screen.')
