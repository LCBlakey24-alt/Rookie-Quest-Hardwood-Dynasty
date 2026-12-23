"""Smoke the GM audit fixes in fresh Bristol and Orlando careers."""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4182')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
                                args=['--no-sandbox', '--disable-dev-shm-usage'])
    for club, width in [('Bristol Breakers', 1280), ('Orlando Comets', 1440)]:
        page = browser.new_page(viewport={'width': width, 'height': 840}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        button = lambda name: page.get_by_role('button', name=name, exact=True)
        nav = lambda name: page.get_by_role('navigation', name='Main navigation').get_by_role('button', name=name, exact=True)
        if club == 'Bristol Breakers':
            button('Load Game').click()
            expect(page.get_by_text('No named careers saved in this browser yet.')).to_be_visible()
            button('Start a GM career').click()
        else:
            button('New GM Career').click()
            page.get_by_role('button', name=re.compile('NABL')).first.click()
        offer_button = button(f'View club offer: {club}')
        card = page.get_by_role('article').filter(has=offer_button)
        quoted = card.locator('dt').filter(has_text='Room for new wages').locator('..').locator('dd').inner_text()
        offer_button.click()
        offer = page.get_by_role('region', name='Opening budget')
        expect(offer.locator('dt').filter(has_text='Room for new wages').locator('..').locator('dd')).to_have_text(quoted)
        button('Accept job').click()
        nav('Summary').click()
        expect(page.get_by_role('heading', name='Season recap pending')).to_be_visible()
        assert 'final season verdict' not in page.locator('main').inner_text()
        nav('Analytics').click()
        expect(page.get_by_text('Play your first league game to see shooting', exact=False)).to_be_visible()
        if club == 'Orlando Comets':
            nav('Draft Room').click()
            expect(page.get_by_text('The draft opens after the NABL Finals.')).to_be_visible()
            expect(button('Run lottery and open draft')).to_be_disabled()
            rules = page.get_by_text('Lottery rules', exact=True)
            rules.click()
            expect(page.get_by_role('status', name='Active lottery weights')).to_be_visible()
            nav('College Basketball').click()
            expect(page.get_by_text('College competition rules', exact=True)).to_be_visible()
            button('Prospect board').click()
            expect(page.get_by_text('Eligible players must still meet the draft entry rules.', exact=False)).to_be_visible()
        page.reload()
        button('Continue').click()
        expect(page.locator('.gm-club-header')).to_be_visible()
        assert not errors, errors
        page.close()
    browser.close()
    print('Bristol and Orlando: career setup, quotes, season summary, analytics and reload. Orlando draft and college checks passed.')
