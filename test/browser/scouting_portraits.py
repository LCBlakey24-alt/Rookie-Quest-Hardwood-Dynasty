"""Browse full professional offers, attached academy players, unsigned players and individual college squads."""
import os

from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def fingerprint(portrait):
    return tuple(portrait.get_attribute(key) for key in ('data-face-recipe', 'data-face-detail'))


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for club, league, count in [('Bristol Breakers', 'BSBL · Great Britain', 10), ('Orlando Comets', 'NABL · US & Canada', 12)]:
        page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))
        button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
        button(page, league).click()
        button(page, 'View club offer: ' + club).click()
        summary = page.get_by_text(f'Full squad ({count})', exact=True)
        summary.focus()
        summary.press('Enter')
        heads = page.locator('.offer-roster svg.player-portrait')
        expect(heads).to_have_count(count)
        assert len({fingerprint(head) for head in heads.all()}) == count
        summary.press('Enter')
        expect(heads).to_have_count(0)
        button(page, 'Accept job').click()
        if club == 'Bristol Breakers':
            button(page, 'Free Agents').click()
            free_agent = page.locator('.box-score-row').filter(has=button(page, 'Shortlist Oskar Lind'))
            unsigned = free_agent.locator('svg.player-portrait')
            expect(unsigned).to_be_visible()
            expect(unsigned.locator('text')).to_have_count(0)
            unsigned_face = fingerprint(unsigned)
            academy = page.get_by_role('region', name='Club Academy')
            academy_head = academy.locator('svg.player-portrait').first
            expect(academy_head).to_be_visible()
            assert academy_head.get_attribute('data-kit-body') != unsigned.get_attribute('data-kit-body')
            assert fingerprint(academy_head) != unsigned_face
            page.reload()
            button(page, 'Continue').click()
            button(page, 'Free Agents').click()
            expect(unsigned).to_be_visible()
            assert fingerprint(unsigned) == unsigned_face
        else:
            button(page, 'College Basketball').click()
            button(page, 'Prospect board').click()
            school = page.get_by_label('Prospect school')
            school.select_option(index=1)
            portraits = page.get_by_role('table', name='College prospect board').locator('svg.player-portrait')
            expect(portraits).to_have_count(10)
            first = {fingerprint(head) for head in portraits.all()}
            assert len(first) == 10
            school.select_option(index=96)
            expect(portraits).to_have_count(10)
            last = {fingerprint(head) for head in portraits.all()}
            assert len(last) == 10 and first.isdisjoint(last)
        assert not errors, errors
        page.close()
    browser.close()
    print('Full squads, unsigned and academy kits, persisted faces and college headshots passed.')
