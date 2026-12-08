"""All pro marks and college conference marks resolve in the actual competition screens."""
import os
from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    button('New GM Career').click()
    directory = page.get_by_role('group', name='Choose a league')
    choices = directory.locator('.competition-choice')
    disclosure = button('Change league')
    expect(disclosure).to_be_hidden()
    marks = choices.locator('img')
    sources = marks.evaluate_all("""async images => {
        await Promise.all(images.map(image => image.decode()));
        return images.map(image => image.getAttribute('src'));
    }""")
    assert len(set(sources)) == len(sources) == 17
    for choice in choices.all():
        title = choice.get_attribute('title')
        choice.click()
        expect(choice).to_have_attribute('aria-pressed', 'true')
        heading = page.get_by_role('heading', name=title, level=1, exact=True)
        expect(heading).to_be_visible()
        family = choice.locator('strong').evaluate('el => getComputedStyle(el).fontFamily')
        assert heading.locator('.league-title').evaluate('el => getComputedStyle(el).fontFamily') == family
        expect(page.get_by_role('heading', name='Choose your club', level=2, exact=True)).to_be_visible()
    for width in (1280, 390, 320):
        page.set_viewport_size({'width': width, 'height': 800})
        if width <= 700:
            expect(disclosure).to_be_visible()
            if disclosure.get_attribute('aria-expanded') == 'false':
                expect(choices.first).to_be_hidden()
                disclosure.click()
            expect(disclosure).to_have_attribute('aria-expanded', 'true')
        expect(choices.first).to_be_visible()
        assert directory.evaluate('d => d.scrollWidth <= d.clientWidth + 1')
        for choice in choices.all():
            box = choice.bounding_box()
            assert box['x'] >= 0 and box['x'] + box['width'] <= width + 1
            assert box['height'] >= 42
    button('IBL · Spain & Andorra').click()
    expect(disclosure).to_have_attribute('aria-expanded', 'false')
    expect(choices.first).to_be_hidden()
    expect(page.locator('[data-club-offer]').first).to_be_focused()
    page.set_viewport_size({'width': 1280, 'height': 800})
    button('NABL · US & Canada').click()
    button('View club offer: Orlando Comets').click()
    button('Accept job').click()
    expect(page.locator('.gm-club-header .league-mark')).to_have_attribute('src', '/league-marks/nabl.svg')
    button('League').click()
    expect(page.get_by_role('heading', name='NABL standings')).to_be_visible()
    expect(page.locator('.competition-heading .league-mark')).to_have_attribute('src', '/league-marks/nabl.svg')
    button('College Basketball').click()
    expect(page.locator('.competition-heading .league-mark')).to_have_attribute('src', '/league-marks/college.svg')
    college = page.get_by_role('combobox', name='College conference')
    college_assets = []
    for name in college.locator('option').all_text_contents():
        college.select_option(label=name)
        expect(page.get_by_role('table', name=f'{name} college standings')).to_be_visible()
        emblem = page.locator('.college-conference-select img')
        expect(emblem).to_have_attribute('src', '/league-marks/conferences/' + name.lower().replace(' ', '-') + '.svg')
        college_assets.append(emblem.evaluate('async img => { await img.decode(); return img.src; }'))
    assert len(set(college_assets)) == len(college_assets) == 16
    assert not errors, errors
    browser.close()
    print('17 selectable professional league marks, the college circuit and 16 conference emblems passed.')
