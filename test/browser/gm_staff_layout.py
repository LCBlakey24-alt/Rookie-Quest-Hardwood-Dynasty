"""Check career calendar and staff controls inside panels that clip overflow."""
import os

from playwright.sync_api import expect, sync_playwright


def check_panel(panel):
    expect(panel).to_be_visible()
    # The page can have a perfect scrollWidth even when the right side of a
    # selector, its arrow and the text beneath it disappear behind its panel.
    overflow = panel.evaluate("""panel => {
        const bounds = panel.getBoundingClientRect();
        const sizes = [panel.scrollWidth - panel.clientWidth];
        for (const select of panel.querySelectorAll('select')) {
            const box = select.getBoundingClientRect();
            sizes.push(box.right - bounds.right, bounds.left - box.left);
        }
        return Math.max(...sizes);
    }""")
    assert overflow <= 1, (panel, overflow)


def check_club(browser, club, width, height):
    mobile = width <= 700
    page = browser.new_page(viewport={'width': width, 'height': height}, has_touch=mobile,
                            is_mobile=mobile, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173/'))

    def click(name):
        button = page.get_by_role('button', name=name, exact=True)
        if mobile:
            button.tap()
        else:
            button.click()

    def navigate(name):
        if mobile:
            click('Career menu')
        click(name)

    click('New GM Career'); click('Confirm manager profile')
    if club == 'Orlando Comets':
        if mobile:
            click('Change league')
        click('NABL · US & Canada')
    click('View club offer: ' + club)
    click('Accept job')
    navigate('Staff')
    page.evaluate('async () => { await document.fonts.ready; }')
    days = page.locator('.gm-calendar-days')
    today = days.locator('li[aria-current] strong')
    expect(today.locator('small')).to_have_text('Today' if club == 'Bristol Breakers' else 'Now')
    check_panel(today)
    if mobile:
        assert days.locator('li > span').evaluate_all(
            '(items) => items.every(item => item.scrollWidth <= item.clientWidth + 1)')
    controls = page.locator('article').filter(has=page.get_by_role('heading', name='Staff responsibilities'))
    check_panel(controls)
    # Britain trains by the week; every other league prepares game by game.
    lead = page.get_by_label('Weekly practice lead' if club == 'Bristol Breakers' else 'Practice lead')
    lead.select_option('staff')
    expect(lead).to_have_value('staff')
    check_panel(controls)
    navigate('Dashboard')
    click('Quick Sim My Next Game')
    navigate('Staff')
    workload = page.get_by_role('region', name='Workload planner')
    expect(workload.get_by_role('columnheader', name='Last game')).to_be_visible()
    check_panel(workload)
    navigate('Results')
    reviews = page.get_by_role('article', name='Staff reviews')
    check_panel(reviews)
    click('Request review')
    expect(reviews.get_by_text('Requested review')).to_be_visible()
    check_panel(reviews)
    assert not errors, errors
    print(f'{club} at {width}×{height} passed calendar, delegation, workload and staff reviews.', flush=True)
    page.close()


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    check_club(browser, 'Bristol Breakers', 360, 800)
    check_club(browser, 'Orlando Comets', 375, 812)
    check_club(browser, 'Bristol Breakers', 1280, 720)
    browser.close()
