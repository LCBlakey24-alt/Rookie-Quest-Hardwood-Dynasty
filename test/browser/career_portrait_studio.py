"""Check the offline portrait bank, generated recruits, signing, release and named save reload."""
import os
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def open_career(page, url, league, team):
    page.goto(url)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, league).click()
    button(page, 'View club offer: ' + team).click()
    button(page, 'Accept job').click()


def resume(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    expect(page.locator('.save-status[role=alert]')).to_have_count(0)
    page.reload()
    button(page, 'Continue').click()


def face(portrait, kind):
    expect(portrait).to_have_attribute('data-portrait-kind', kind)
    expect(portrait.locator('image[id$="-plate"]')).to_have_attribute('opacity', '1', timeout=25000)
    key = portrait.get_attribute('data-portrait-key')
    assert key
    return key


url = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
origin = urlsplit(url).netloc

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for league, club in [('BSBL · Great Britain', 'Bristol Breakers'), ('NABL · US & Canada', 'Orlando Comets')]:
        page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
        page.set_default_timeout(15000)
        errors = []
        asset_errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda response: asset_errors.append((response.status, response.url))
                if '/art/portraits/' in response.url and response.status >= 400 else None)
        # The local production build keeps providing portraits with no external generator available.
        page.route('http**://**/*', lambda route: route.continue_()
                   if urlsplit(route.request.url).netloc == origin else route.abort())
        open_career(page, url, league, club)
        if club == 'Bristol Breakers':
            button(page, 'Free Agents').click()
            opening = page.locator('svg[data-portrait-kind="reserve"]')
            expect(opening).to_have_count(10)
            assert len({face(head, 'reserve') for head in opening.all()}) == 10
            academy = page.get_by_role('region', name='Club Academy')
            eligible = academy.locator('button[aria-label^="Promote academy prospect"]:enabled').first
            expect(eligible).to_be_enabled()
            name = eligible.get_attribute('aria-label').removeprefix('Promote academy prospect ')
            academy_face = academy.get_by_role('article', name=name, exact=True).locator('svg.player-portrait')
            key = face(academy_face, 'generated')
            shirt = academy_face.get_attribute('data-kit-body')
            eligible.click()
            button(page, 'Roster').click()
            row = button(page, name)
            assert face(row.locator('svg.player-portrait'), 'generated') == key
            row.click()
            dossier = page.get_by_role('img', name='Portrait of ' + name, exact=True)
            assert face(dossier, 'generated') == key
            button(page, 'Back to roster').click()
            expect(row).to_be_focused()
            button(page, 'Contracts').click()
            contract = page.locator('.box-score-row').filter(has=page.get_by_text(name, exact=True))
            contract.get_by_role('button', name='Release', exact=True).click()
            button(page, 'Free Agents').click()
            candidate = page.locator('.box-score-row').filter(has=button(page, 'Shortlist ' + name)).locator('svg.player-portrait')
            assert face(candidate, 'generated') == key
            assert candidate.get_attribute('data-kit-body') != shirt
            expect(candidate.locator('text')).to_have_count(0)
            resume(page)
            button(page, 'Free Agents').click()
            assert face(candidate, 'generated') == key
        else:
            button(page, 'College Basketball').click()
            button(page, 'Prospect board').click()
            school = page.get_by_label('Prospect school')
            school.select_option(index=1)
            prospects = page.get_by_role('table', name='College prospect board').locator('svg.player-portrait')
            expect(prospects).to_have_count(10)
            first = {face(head, 'generated') for head in prospects.all()}
            shirt = prospects.first.get_attribute('data-kit-body')
            school.select_option(index=2)
            second = {face(head, 'generated') for head in prospects.all()}
            assert len(first) == len(second) == 10 and first.isdisjoint(second)
            assert prospects.first.get_attribute('data-kit-body') != shirt
            resume(page)
            button(page, 'College Basketball').click()
            button(page, 'Prospect board').click()
            school.select_option(index=1)
            assert {face(head, 'generated') for head in prospects.all()} == first
        assert not errors and not asset_errors, (errors, asset_errors)
        page.close()
    browser.close()
    print('Ten bank portraits; a generated academy signing and release; college intakes, local rendering and reload passed.')
