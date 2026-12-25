"""Check club identity at its actual display sizes, across careers and navigation."""
import os
import re

from playwright.sync_api import expect, sync_playwright


def nav(page, name):
    menu = page.get_by_role('button', name='Career menu', exact=True)
    if menu.is_visible():
        menu.click()
    page.get_by_role('navigation', name='Main navigation').get_by_role('button', name=name, exact=True).click()


def bounds(element):
    box = element.bounding_box()
    assert box
    return box['x'], box['y'], box['width'], box['height']


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    for club, family, width, motion in [
        ('Bristol Breakers', 'Barlow Condensed', 1280, 'no-preference'),
        ('Leeds Lightning', 'Chakra Petch', 390, 'reduce'),
    ]:
        page = browser.new_page(viewport={'width': width, 'height': 844}, reduced_motion=motion)
        page.set_default_timeout(12000)
        page.goto(os.environ.get('GAME_URL', 'http://127.0.0.1:4173'))
        page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
        page.get_by_role('button', name=f'View club offer: {club}', exact=True).click()
        page.get_by_role('button', name='Accept job', exact=True).click()

        header = page.locator('.gm-club-header')
        heading = header.get_by_role('heading', name=club, exact=True)
        expect(heading).to_be_visible()
        expect(heading).to_have_css('font-family', re.compile(re.escape(family)))
        matchup = page.locator('.gm-fixture-pairing')
        expect(matchup.locator('.gm-fixture-identity small')).to_have_text(['Home', 'Away'])
        wordmark = matchup.locator('.gm-fixture-identity > span').filter(has_text=club)
        expect(wordmark).to_have_css('font-family', re.compile(re.escape(family)))
        calendar = page.get_by_role('region', name='Club calendar')
        header.locator(':scope > img').evaluate('(img) => img.decode()')
        expect(calendar.locator('li')).to_have_count(7)
        expect(calendar.locator('[aria-current="date"]')).to_contain_text('Today')
        decision = page.locator('.gm-first-week-guide summary')
        expect(decision).to_contain_text('Set your opening lineup')
        decision.click()
        page.get_by_role('button', name='Let Staff Pick the Lineup').click()
        expect(decision).to_contain_text('plan saved')
        decision.click()
        calendar_before = bounds(calendar)
        assert bounds(header)[1] < calendar_before[1]
        schedule = calendar.get_by_role('button', name='Full schedule', exact=True)
        schedule.focus()
        schedule.press('Enter')
        expect(schedule).to_be_focused()
        expect(schedule).to_have_attribute('aria-current', 'page')
        # Away from the Dashboard the week strip is condensed on purpose: same width, never taller.
        expect(calendar).to_have_attribute('data-condensed', 'true')
        condensed = bounds(calendar)
        assert condensed[2] == calendar_before[2] and condensed[3] <= calendar_before[3], (condensed, calendar_before)
        # Detect a replaced/animated header, even after the fade would have finished.
        header_handle = header.element_handle()
        page.get_by_role('button', name='Settings', exact=True).click()
        settings = page.get_by_role('dialog', name='Settings')
        settings.get_by_role('button', name='League', exact=True).click()
        settings.get_by_role('button', name='Done', exact=True).click()
        view = page.locator('.gm-career-view')
        view_handle = view.element_handle()
        calendar_handle = calendar.element_handle()
        nav(page, 'League')
        expect(page.locator('img.team-table-logo')).to_have_count(12)
        assert bounds(page.locator('img.team-table-logo').first)[2:] == (24, 24)
        assert header.evaluate('(el, previous) => el === previous', header_handle)
        assert calendar.evaluate('(el, previous) => el === previous', calendar_handle)
        assert view.evaluate('(el, previous) => el === previous', view_handle)
        assert header.evaluate('(el) => getComputedStyle(el).animationName') == 'none'
        assert calendar.evaluate('(el) => getComputedStyle(el).animationName') == 'none'
        assert page.get_by_role('table', name='BSBL regular season standings').get_by_role('row').first.evaluate('(el) => getComputedStyle(el).fontVariantNumeric') == 'tabular-nums'
        if motion == 'reduce':
            expect(view).to_have_css('transition-duration', '0s')
        else:
            expect(view).to_have_css('transition-property', 'opacity')
            expect(view).to_have_css('transition-duration', '0.15s')
            page.get_by_role('button', name='Settings', exact=True).click()
            settings.get_by_role('button', name='Reduced', exact=True).click()
            settings.get_by_role('button', name='Done', exact=True).click()
            expect(view).to_have_css('transition-duration', '0s')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        nav(page, 'Main menu')
        expect(page.locator('.gm-menu-club')).to_have_text(club)
        expect(page.locator('.gm-menu-career svg path[fill="currentColor"]')).to_have_count(1)
        page.get_by_role('button', name='Continue', exact=True).click()
        expect(heading).to_be_visible()
        if motion == 'no-preference':
            page.reload()
            page.get_by_role('button', name='Continue', exact=True).click()
            assert page.locator('body').evaluate("el => el.classList.contains('reduced-motion')")
        page.close()
        print(f'{club}: full, small and one-colour crests, current day, saved menu, {width}px navigation and {motion} motion passed.', flush=True)
    page = browser.new_page()
    page.goto(os.environ.get('GAME_URL', 'http://127.0.0.1:4173'))
    page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
    page.get_by_role('button', name='NABL · US & Canada', exact=True).click()
    page.get_by_role('button', name='View club offer: Orlando Comets').click()
    offer = page.get_by_role('region', name='Club offer')
    face = offer.locator('h1').evaluate('(el) => getComputedStyle(el).fontFamily')
    canvas = offer.evaluate("(el) => getComputedStyle(el).getPropertyValue('--club-canvas')")
    primary = lambda family: family.split(',')[0].strip()
    assert primary(face) != 'system-ui'
    offer.locator('.club-kit-preview summary').click()
    wordmark = offer.locator('.club-kits figure svg text').first
    # Fallback stacks may differ between HTML and SVG text; the packaged face must match.
    assert primary(wordmark.evaluate('(el) => getComputedStyle(el).fontFamily')) == primary(face)
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.get_by_role('heading', name='Orlando Comets', exact=True)).to_be_visible()
    assert primary(page.locator('.gm-club-title h2').evaluate('(el) => getComputedStyle(el).fontFamily')) == primary(face)
    assert page.locator('.app-shell').evaluate("(el) => getComputedStyle(el).getPropertyValue('--club-canvas')") == canvas
    page.close()
    print(f'Orlando Comets: packaged font {face} and base {canvas} matched across club offer, kit and dashboard.', flush=True)
    browser.close()
