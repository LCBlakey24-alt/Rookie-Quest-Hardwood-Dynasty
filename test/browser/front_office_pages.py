"""Exercise every enabled career destination with two clubs and check the shared page layout."""
import os

from playwright.sync_api import expect, sync_playwright


def check_club(browser, club, league, width, height, tv):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    if tv:
        button('Settings').click()
        button('TV').click()
        button('Back to main menu').click()
    button('New GM Career').click(); button('Confirm manager profile').click()
    button(league).click()
    button(f'View club offer: {club}').click()
    button('Accept job').click()

    menu = page.get_by_role('navigation', name='Main navigation')
    expect(menu).to_be_visible()
    tabs = menu.locator('button:enabled').evaluate_all('(buttons) => buttons.map(b => b.getAttribute("aria-label"))')
    expected = ['Main menu', 'Dashboard', 'Inbox', 'GM Office', 'Roster', 'Dressing room', 'Development',
                'Training', 'Tactics', 'Transfer market', 'Free Agents', 'Trade Centre']
    if club == 'Orlando Comets':
        expected.extend(['College Basketball', 'Draft Room'])
    expected.extend(['Contracts', 'Contract Offers', 'Board & Finance', 'Staff', 'Schedule',
                     'Results', 'League', 'Playoffs', 'Summary', 'Analytics'])
    assert tabs == expected, (club, tabs)
    assert page.evaluate("async () => (await document.fonts.load('500 16px Inter')).length > 0")
    for tab in tabs:
        if tab == 'Main menu':
            continue
        control = menu.get_by_role('button', name=tab, exact=True)
        control.click()
        expect(control).to_have_attribute('aria-current', 'page')
        expect(page.locator('.gm-club-header').get_by_role('heading', name=club, exact=True)).to_be_visible()
        expect(page.locator('.gm-calendar-days > li')).to_have_count(7)
        assert page.locator('.gm-career-view').inner_text().strip(), tab
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (club, tab, 'page overflow')

    menu.get_by_role('button', name='Roster', exact=True).click()
    roster = page.get_by_role('group', name='Filter roster')
    roster.get_by_role('button', name='Starters').click()
    expect(roster.get_by_role('button', name='Starters')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('[data-profile-player]')).to_have_count(5)
    if club == 'Bristol Breakers':
        menu.get_by_role('button', name='League', exact=True).click()
        table = page.get_by_role('table', name='BSBL regular season standings')
        expect(table.get_by_role('row')).to_have_count(13)
        expect(table.locator('tbody tr[aria-current=true]')).to_contain_text(club)

    assert not errors, errors
    print(f'{club}: {len(tabs)-1} career pages at {width}×{height}, filters, fonts and calendar passed.', flush=True)
    page.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    check_club(browser, 'Bristol Breakers', 'BSBL · Great Britain', 1440, 900, False)
    check_club(browser, 'Orlando Comets', 'NABL · US & Canada', 1920, 1080, True)
    browser.close()
