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
    button('New GM Career').click(); button('Confirm manager profile').click()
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
    pro_crests = set()
    pro_faces = set()
    for choice in choices.all():
        title = choice.get_attribute('title')
        choice.click()
        expect(choice).to_have_attribute('aria-pressed', 'true')
        heading = page.get_by_role('heading', name=title, level=1, exact=True)
        expect(heading).to_be_visible()
        family = choice.locator('strong').evaluate('el => getComputedStyle(el).fontFamily')
        assert heading.locator('.league-title').evaluate('el => getComputedStyle(el).fontFamily') == family
        expect(page.get_by_role('heading', name='Choose your club', level=2, exact=True)).to_be_visible()
        cards = page.locator('.team-select-card')
        identities = cards.evaluate_all('''async cards => Promise.all(cards.map(async card => {
            const crest = card.querySelector('img.team-select-logo');
            await crest.decode();
            const style = getComputedStyle(card.querySelector('h3'));
            const faces = await document.fonts.load(style.fontWeight + ' 18px ' + style.fontFamily);
            if (!faces.length) throw Error('Missing club typeface: ' + style.fontFamily);
            return [crest.currentSrc, style.fontFamily];
        }))''')
        for crest, face in identities:
            pro_crests.add(crest)
            pro_faces.add(face)
    assert len(pro_crests) == len(pro_faces) == 290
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
    for league, club, alternate, trim in [
        ('BSBL · Great Britain', 'Bristol Breakers', '#0B1020', '#FFE3B4'),
        ('FPL · France', 'Paris Muses', '#613628', '#EDCD93'),
    ]:
        button(league).click()
        button('View club offer: ' + club).click()
        page.get_by_text('Home, away & alternate kits', exact=True).click()
        offer = page.get_by_role('region', name='Club offer')
        assert offer.evaluate("el => getComputedStyle(el).getPropertyValue('--club-trim').trim()") == trim
        kits = offer.locator('figure[data-kit-body]')
        expect(kits).to_have_count(3)
        expect(kits.last).to_have_attribute('data-kit-body', alternate)
        for garment in kits.locator('[data-kit-garment]').all():
            expect(garment).to_have_attribute('stroke', trim)
        button('Back to clubs').click()
    button('NABL · US & Canada').click()
    button('View club offer: Orlando Comets').click()
    button('Accept job').click()
    expect(page.locator('.gm-club-header .league-mark')).to_have_attribute('src', '/league-marks/nabl.svg')
    button('League').click()
    expect(page.get_by_role('heading', name='NABL standings')).to_be_visible()
    expect(page.locator('.competition-heading .league-mark')).to_have_attribute('src', '/league-marks/nabl.svg')
    guide = page.locator('details.club-guide')
    guide.locator('summary').click()
    picker = guide.get_by_role('combobox', name='Choose club')
    expect(picker).to_have_value('nabl-orl')
    expect(guide).to_contain_text('Lake Eola Observatory')
    expect(guide.locator('figure')).to_have_count(3)
    guide.get_by_role('button', name='Next club').click()
    assert picker.input_value() != 'nabl-orl'
    guide.get_by_role('button', name='Previous club').click()
    expect(picker).to_have_value('nabl-orl')
    picker.select_option('nabl-bos')
    expect(guide.locator('h3')).to_contain_text('Boston Foundry')
    expect(guide.locator('.club-guide-crest img')).to_have_attribute('src', '/world-crests/nabl-bos.webp')
    button('College Basketball').click()
    expect(page.locator('.competition-heading .league-mark')).to_have_attribute('src', '/league-marks/college.svg')
    college = page.get_by_role('combobox', name='College conference')
    college_assets = []
    school_crests = set()
    for name in college.locator('option').all_text_contents():
        college.select_option(label=name)
        expect(page.get_by_role('table', name=f'{name} college standings')).to_be_visible()
        school_crests.update(page.get_by_role('table', name=f'{name} college standings').locator('img').evaluate_all(
            'async imgs => Promise.all(imgs.map(async img => { await img.decode(); return img.currentSrc; }))'))
        emblem = page.locator('.college-conference-select img')
        expect(emblem).to_have_attribute('src', '/league-marks/conferences/' + name.lower().replace(' ', '-') + '.svg')
        college_assets.append(emblem.evaluate('async img => { await img.decode(); return img.src; }'))
    assert len(school_crests) == 96
    assert len(set(college_assets)) == len(college_assets) == 16
    button('Prospect board').click()
    school = page.get_by_role('combobox', name='Prospect school')
    for name in ['Portland ME Wickies College', 'Providence Millwrights College']:
        school.select_option(label=name)
        heading = page.get_by_role('heading', name=name, exact=True)
        expect(heading).to_be_visible()
        wordmark = heading.locator('.club-wordmark-name')
        assert name + ' Display' in wordmark.evaluate('el => getComputedStyle(el).fontFamily')
        emblem = page.locator('.college-school-heading img')
        assert emblem.evaluate('async img => { await img.decode(); return img.naturalWidth > 0; }')
    school.select_option(label='All colleges')
    expect(page.get_by_role('heading', name='College prospect board', exact=True)).to_be_visible()
    expect(page.locator('.college-school-heading')).to_have_count(0)
    assert not errors, errors
    browser.close()
    print('290 pro crests and headline faces, 96 school crests, 17 pro leagues, 16 conferences and selected club kits passed.')
