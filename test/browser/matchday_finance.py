"""Play the same Bristol home date in separate careers through the real GM UI."""
import os
import re

from playwright.sync_api import expect, sync_playwright


def button(page, label):
    return page.get_by_role('button', name=label, exact=True)


def wait_save(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)


def fixture_club(page, side):
    participant = page.locator('.gm-fixture-club').filter(has=page.get_by_text(side, exact=True))
    return ' '.join(participant.locator('.club-wordmark').text_content().split())


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),
                                 args=['--no-sandbox', '--no-zygote'])
    observed = {}
    for mode, price in [('quick', 12), ('halftime', 18), ('bulk', 18), ('live', 18), ('premium', 26)]:
        page = browser.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce')
        page.set_default_timeout(20_000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(os.environ.get('GAME_URL', 'http://127.0.0.1:8831/'))
        button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
        button(page, 'View club offer: Bristol Breakers').click()
        button(page, 'Accept job').click()
        dashboard = button(page, 'Dashboard')
        finance = button(page, 'Board & Finance')
        matchday = page.get_by_role('article', name='Matchday finances')
        finance.click()
        expect(matchday).to_contain_text('0 home games recorded')
        original_budget = page.get_by_role('article', name='Player payroll budget').inner_text()
        opponent = matchday.get_by_role('heading', name=re.compile('^Next home game')).inner_text()
        if price != 18:
            button(matchday, f'Set £{price} tickets').click()
            expect(matchday).to_contain_text(f'Current price: £{price}')
            wait_save(page)
            page.reload()
            button(page, 'Continue').click()
            finance.click()
            expect(matchday).to_contain_text(f'Current price: £{price}')
        dashboard.click()
        for _ in range(6):
            if fixture_club(page, 'Home') == 'Bristol Breakers':
                assert fixture_club(page, 'Away') == opponent.split(': ', 1)[1]
                break
            assert fixture_club(page, 'Away') == 'Bristol Breakers'
            button(page, 'Quick Sim My Next Game').click()
            finance.click()
            expect(matchday).to_contain_text('0 home games recorded')
            dashboard.click()
        else:
            raise AssertionError('Did not find first home match')
        if mode == 'halftime':
            button(page, 'Sim to Half-Time').click()
            expect(button(page, 'Keep Plan')).to_be_visible()
            wait_save(page)
            page.reload()
            button(page, 'Continue').click()
            button(page, 'Keep Plan').click()
        elif mode == 'bulk':
            page.get_by_text('Simulation shortcuts', exact=True).click()
            button(page, 'Finish Regular Season').click()
        elif mode == 'live':
            button(page, 'Coach Live').click()
            expect(button(page, 'Tip Off')).to_be_visible()
            wait_save(page)
            page.reload()
            button(page, 'Continue').click()
            for _ in range(60):
                if button(page, 'View Results').is_visible():
                    break
                page.get_by_role('button', name=re.compile('^(Play Next Minute|Advance to next period)$')).click()
            button(page, 'View Results').click()
        else:
            button(page, 'Quick Sim My Next Game').click()
        finance.click()
        if mode == 'bulk':
            expect(matchday).to_contain_text('11 home games recorded')
            expect(matchday).to_contain_text('No regular-season home games left')
        else:
            expect(matchday).to_contain_text('1 home game recorded')
            matchday.get_by_text('Recent matchday receipts', exact=True).click()
            receipt = matchday.get_by_role('list', name='Matchday receipts').get_by_role('listitem')
            expect(receipt).to_contain_text(opponent.split(': ', 1)[1])
            expect(receipt).to_contain_text(f'£{price} each')
            observed[mode] = receipt.inner_text()
            wait_save(page)
            page.reload()
            button(page, 'Continue').click()
            finance.click()
            expect(matchday).to_contain_text('1 home game recorded')
            matchday.get_by_text('Recent matchday receipts', exact=True).click()
            assert receipt.inner_text() == observed[mode]
        expect(page.get_by_role('article', name='Player payroll budget')).to_contain_text(original_budget.split('Annual player budget: ')[1].splitlines()[0])
        if mode == 'quick':
            # Follow the venue labels through the first road date and compare the actual ledger.
            for _ in range(22):
                receipts = matchday.get_by_role('list', name='Matchday receipts')
                before = receipts.inner_text()
                dashboard.click()
                away = fixture_club(page, 'Away') == 'Bristol Breakers'
                button(page, 'Quick Sim My Next Game').click()
                finance.click()
                matchday.get_by_text('Recent matchday receipts', exact=True).click()
                if away:
                    assert receipts.inner_text() == before
                    break
            else:
                raise AssertionError('Did not find an away date to verify')
        assert not errors, errors
        page.close()
    assert observed['halftime'] == observed['live'], observed
    print(observed)
    print('Quick, halftime, live, and full regular-season simulation all settled the expected home gates.')
