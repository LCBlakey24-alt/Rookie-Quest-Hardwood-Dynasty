"""Exercise the launch sequence and title menu using a fresh browser profile."""
import os

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    url = os.environ.get('GAME_URL', 'http://127.0.0.1:4173')

    page = browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='no-preference')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    skip = page.get_by_role('button', name='Skip intro')
    expect(skip).to_be_focused()
    page.keyboard.press('Escape')
    new_career = page.get_by_role('button', name='New GM Career', exact=True)
    expect(new_career).to_be_focused()
    expect(page.get_by_role('heading', name='Hardwood Champions')).to_have_count(1)
    logo = page.locator('.hd-wordmark-logo')
    expect(logo).to_have_attribute('src', '/branding/hardwood-champions/hardwood-champions-tagline-dark.svg')
    page.wait_for_function("document.querySelector('.hd-wordmark-logo').naturalWidth > 0")
    if os.environ.get('SCREENSHOT_DIR'):
        page.screenshot(path=os.path.join(os.environ['SCREENSHOT_DIR'], 'Hardwood-Champions-title-preview.png'))
    page.get_by_role('button', name='Load Game', exact=True).click()
    expect(page.get_by_role('heading', name='Load Game', exact=True)).to_be_focused()
    page.get_by_role('button', name='Back to main menu').click()
    expect(page.get_by_role('button', name='Load Game', exact=True)).to_be_focused()
    page.reload()
    expect(new_career).to_be_focused()
    expect(skip).to_have_count(0)
    expect(page.get_by_role('button', name='Continue', exact=True)).to_have_count(0)
    new_career.click()
    page.get_by_role('button',name='Confirm manager profile',exact=True).click()
    page.get_by_role('button', name='View club offer: Bristol Breakers').click()
    page.get_by_role('button', name='Accept job', exact=True).click()
    page.get_by_role('button', name='Main menu', exact=True).click()
    expect(page.get_by_role('button', name='Continue', exact=True)).to_be_focused()
    expect(page.get_by_role('complementary', name='Current career')).to_contain_text('Bristol Breakers')
    expect(skip).to_have_count(0)
    # At laptop resolution the TV layout keeps a returning club, every main action
    # and Skip inside the viewport. The studio reveals the actual menu wordmark.
    # The desktop game adds Quit to the last row, so a stand-in is measured as well.
    sizes = ((1280, 800), (1366, 768), (1600, 900), (1920, 1080), (2560, 1440), (1280, 720))
    for layout in ('Standard', 'Compact', 'Extra compact', 'TV'):
        page.get_by_role('button', name='Settings', exact=True).click()
        page.get_by_role('group', name='Interface layout').get_by_role('button', name=layout, exact=True).click()
        page.get_by_role('button', name='Back to main menu').click()
        for quit_row in (False, True):
            if quit_row:
                page.evaluate("""() => { const row = document.querySelector('#hd-title-achievements'), quit = row.cloneNode(true);
                  quit.id = 'hd-title-quit'; quit.childNodes[1].data = 'Quit to Desktop'; quit.lastChild.remove(); row.after(quit); }""")
            for width, height in sizes:
                page.set_viewport_size({'width': width, 'height': height})
                page.wait_for_timeout(120)
                case = (layout, quit_row, width, height)
                assert page.evaluate('() => { scrollTo(0, 9999); const moved = scrollY; scrollTo(0, 0); return moved; }') == 0, case
                rows = page.locator('.gm-title-menu .gm-menu-button').evaluate_all('rows => rows.map(row => [row.id, row.getBoundingClientRect().height, row.scrollWidth - row.clientWidth])')
                assert all(row[1] >= (44 if layout == 'TV' else 40) and row[2] <= 1 for row in rows), (case, rows)
        page.locator('#hd-title-quit').evaluate('row => row.remove()')
    page.evaluate("sessionStorage.removeItem('hardwood-dynasty-opening-seen')")
    page.reload()
    expect(skip).to_be_focused()
    assert skip.evaluate('el => el.getBoundingClientRect().bottom <= innerHeight')
    mark = page.locator('.hd-opening-game .hd-wordmark').element_handle()
    expect(page.get_by_role('button', name='Continue', exact=True)).to_be_focused(timeout=6000)
    assert mark.evaluate("el => el === document.querySelector('.hd-launch .hd-wordmark')")
    page.get_by_role('button', name='Continue', exact=True).click()
    expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
    assert not errors, errors
    page.close()

    page = browser.new_page(viewport={'width': 390, 'height': 844}, reduced_motion='reduce')
    page.goto(url)
    expect(page.get_by_role('button', name='New GM Career', exact=True)).to_be_focused()
    expect(page.get_by_role('button', name='Skip intro')).to_have_count(0)
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    page.set_viewport_size({'width': 320, 'height': 800})
    page.get_by_role('button', name='Settings', exact=True).click()
    page.get_by_role('combobox', name='Text size').select_option('200')
    page.get_by_role('button', name='Back to main menu').click()
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    page.close()

    page = browser.new_page(viewport={'width': 1920, 'height': 1080}, reduced_motion='no-preference')
    page.goto(url)
    expect(page.get_by_role('button', name='Skip intro')).to_be_focused()
    expect(page.locator('.hd-opening-studio')).to_contain_text('Presents')
    expect(page.locator('.hd-opening-game')).to_contain_text('Champions')
    expect(page.get_by_role('button', name='New GM Career', exact=True)).to_be_focused(timeout=6000)
    assert page.evaluate('document.documentElement.scrollHeight === innerHeight')
    print('Title sequence completed, skipped by keyboard, bypassed for reduced motion and kept focus on the latest career.')
    browser.close()
