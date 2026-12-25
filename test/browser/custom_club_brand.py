"""A custom club's type, four colours and individual strip choices survive a career and live reload."""
import os

from playwright.sync_api import expect, sync_playwright


def button(container, name):
    return container.get_by_role('button', name=name, exact=True)


def nav(page, name):
    menu = button(page, 'Career menu')
    if menu.is_visible():
        menu.click()
    button(page.get_by_role('navigation', name='Main navigation'), name).click()


def rgb(hex_colour):
    return 'rgb(' + ', '.join(str(int(hex_colour[i:i + 2], 16)) for i in (1, 3, 5)) + ')'


def token(locator, name):
    return locator.evaluate('(el, name) => getComputedStyle(el).getPropertyValue(name).trim().toLowerCase()', name)


def family(locator):
    return locator.evaluate("el => getComputedStyle(el).fontFamily.split(',')[0].replaceAll('\"', '').trim()")


def check_contrast(locator):
    # Convert the actual rendered solid colours, including CSS color-mix values, to sRGB.
    ratio = locator.evaluate("""el => {
      const ctx = document.createElement('canvas').getContext('2d');
      const luminance = colour => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, alpha] = ctx.getImageData(0, 0, 1, 1).data;
        if (alpha !== 255) throw Error('Expected a solid control surface: ' + colour);
        const linear = n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
        return .2126 * linear(r/255) + .7152 * linear(g/255) + .0722 * linear(b/255);
      };
      const css = getComputedStyle(el), fg = luminance(css.color), bg = luminance(css.backgroundColor);
      return (Math.max(fg,bg) + .05) / (Math.min(fg,bg) + .05);
    }""")
    assert ratio >= 4.5, ratio


def choose_font(page, trigger, gallery, name):
    trigger.press('Enter')
    dialog = page.get_by_role('dialog', name=gallery)
    choice = button(dialog, name)
    choice.press('Enter')
    expect(dialog).not_to_be_visible()
    expect(trigger).to_be_focused()


def check_strips(container, club, expected_body, primary_face):
    figures = container.locator('.club-kits figure')
    assert figures.count() == 3
    home, away, alternate = figures.nth(0), figures.nth(1), figures.nth(2)
    city, nickname = club.split(' ', 1)
    expect(home.locator('.kit-wordmark')).to_have_text(nickname.upper())
    expect(away.locator('.kit-wordmark')).to_have_text(city.upper())
    expect(home).to_have_attribute('data-kit-body', expected_body)
    assert family(home.locator('.kit-wordmark')) == primary_face
    assert family(alternate.locator('.kit-wordmark')) == 'Black Ops One'
    expect(alternate).to_have_attribute('data-kit-body', '#592156')


def exercise(browser, club, scheme, face, tv):
    page = browser.new_page(viewport={'width': 1920 if tv else 390, 'height': 1080 if tv else 844}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))
    button(page, 'Settings').click()
    button(page, 'TV' if tv else 'Compact').click()
    if not tv:
        page.get_by_role('combobox', name='Text size').select_option('150')
    button(page, 'Back to main menu').click()
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    editor = page.locator('.club-custom-setup')
    editor.locator(':scope > summary').press('Enter')
    editor.get_by_label('Club name', exact=True).fill(club)
    editor.get_by_label('City', exact=True).fill(club.split()[0])
    editor.get_by_label('3-letter code').fill(club[:3].upper())
    # Numbering and the back preview must refer to the same squad member.
    numbering = editor.get_by_label('Player for numbering')
    second = numbering.select_option(index=1)[0]
    surname = numbering.locator('option:checked').inner_text().split()[-1].upper()
    number = editor.get_by_label('Jersey number', exact=True)
    number.fill('07')
    expect(editor.locator('.kit-number')).to_have_text(['07'] * 3)
    button(editor, 'Back').click()
    preview_player = editor.get_by_label('Preview surname')
    expect(preview_player).to_have_value(second)
    expect(editor.locator('.kit-wordmark')).to_have_text([surname] * 3)
    third = preview_player.select_option(index=2)[0]
    expect(numbering).to_have_value(third)
    expect(number).to_have_value('')
    number.fill('53')
    expect(editor.locator('.kit-number')).to_have_text(['53'] * 3)
    button(editor, 'Front').click()
    numbering.select_option(second)
    expect(number).to_have_value('07')
    slots = [editor.get_by_label(label) for label in ('Base background', 'Primary • key actions', 'Secondary • supporting accents', 'Trim • small details')]
    original = [slot.input_value() for slot in slots]
    choose_font(page, button(editor, 'Club font'), 'Club fonts', face)
    editor.get_by_role('combobox', name='Strip', exact=True).select_option('alternate')
    editor.get_by_label('Shirt & shorts colour').fill('#592156')
    choose_font(page, button(editor, 'Wordmark font'), 'Jersey fonts', 'Black Ops One')
    schemes = editor.get_by_role('group', name='Club colour schemes')
    preset = button(schemes, scheme)
    preset.press('Enter')
    expect(preset).to_have_attribute('aria-pressed', 'true')
    selected = [slot.input_value() for slot in slots]
    assert selected != original
    button(editor, 'Restore my colours').press('Enter')
    assert [slot.input_value() for slot in slots] == original
    preset.press('Enter')
    assert [slot.input_value() for slot in slots] == selected
    if not tv:
        # Deliberately difficult colours must remain exact in the kit and editable fields.
        slots[0].fill('#fff4fa')
        slots[1].fill('#29112c')
        expect(preset).to_have_attribute('aria-pressed', 'false')
    base, primary, secondary, trim = [slot.input_value() for slot in slots]
    preview = editor.get_by_role('region', name='GM palette preview')
    expect(preview.get_by_role('heading', name=club)).to_be_visible()
    assert family(preview.get_by_role('heading', name=club)) == face
    canvas, accent = token(preview, '--club-canvas'), token(preview, '--club-accent')
    assert (canvas != base and accent != primary) if not tv else (canvas == base and accent == primary)
    for surface in (editor, preview):
        expect(surface).to_have_css('background-color', rgb(canvas))
    check_strips(editor, club, primary, face)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    review = button(page, 'Review custom club offer')
    review.press('Enter')
    offer = page.get_by_role('region', name='Club offer')
    expect(offer.get_by_role('heading', name=club)).to_be_focused()
    expect(offer.locator('summary').filter(has_text='Home court')).to_have_count(0)
    assert family(offer.locator('h1')) == face
    expect(page.locator('.gm-setup-page')).to_have_css('background-color', rgb(canvas))
    check_contrast(button(offer, 'Accept job'))
    offer.locator('.club-kit-preview summary').press('Enter')
    check_strips(offer, club, primary, face)
    crest = offer.locator('.offer-club-lockup > img')
    assert 'data:image/' in crest.get_attribute('src'), crest.get_attribute('src')[:90]
    button(offer, 'Back to clubs').press('Enter')
    expect(review).to_be_focused()
    assert [slot.input_value() for slot in slots] == [base, primary, secondary, trim]
    review.press('Enter')
    button(offer, 'Accept job').press('Enter')
    header = page.locator('.gm-club-header')
    expect(header.get_by_role('heading', name=club)).to_be_visible()
    assert family(header.get_by_role('heading', name=club)) == face
    shell = page.locator('.app-shell')
    for key, value in [('primary', primary), ('secondary', secondary), ('trim', trim), ('canvas', canvas), ('accent', accent)]:
        assert token(shell, '--club-' + key) == value
    expect(shell).to_have_css('background-color', rgb(canvas))
    expect(shell.locator(':scope > .content-area')).to_have_css('background-color', rgb(canvas))
    expect(page.locator('#match-day-label')).to_have_css('color', rgb(accent))
    tactic = page.locator('.match-day-panel .tactics-summary-row span').first
    expect(tactic).to_have_css('background-color', rgb(token(shell, '--club-support-surface')))
    expect(tactic).to_have_css('border-color', rgb(token(shell, '--club-trim-rule')))
    check_contrast(tactic)
    studio = page.locator('details.club-kit-preview')
    studio.locator('summary').press('Enter')
    check_strips(studio, club, primary, face)
    button(studio, 'Back').click()
    studio.get_by_label('Preview surname').select_option(second)
    expect(studio.locator('.kit-wordmark')).to_have_text([surname] * 3)
    expect(studio.locator('.kit-number')).to_have_text(['07'] * 3)
    nav(page, 'Roster')
    if tv:
        active = button(page.get_by_role('navigation', name='Main navigation'), 'Roster')
        expect(active).to_have_css('color', rgb(accent))
        check_contrast(active)
    roster = page.locator('.roster-screen')
    expect(roster.locator('.player-portrait').first).to_have_attribute('data-kit-body', primary)
    expect(roster).not_to_contain_text('Fan Culture')
    expect(roster).not_to_contain_text('Historic Players')
    expect(roster).not_to_contain_text('Rivalries')
    assert family(roster.locator('.roster-profile-link strong').first) == 'Inter'
    # Accessibility settings take precedence over club colours for interactive controls.
    button(page, 'Settings').click()
    settings = page.get_by_role('dialog', name='Settings')
    settings.get_by_role('checkbox', name='High contrast').check()
    button(settings, 'Done').click()
    expect(page.locator('html')).to_have_attribute('data-high-contrast', 'true')
    check_contrast(roster.get_by_role('button', name='All', exact=True))
    button(page, 'Settings').click()
    settings.get_by_role('checkbox', name='High contrast').uncheck()
    button(settings, 'Done').click()
    nav(page, 'Dashboard')
    button(page, 'Coach Live').click()
    live = page.locator('.live-coaching-page')
    for opening in (True, False):
        if not opening:
            page.reload()
            button(page, 'Continue').click()
        board = live.locator('.broadcast-team').filter(has_text=club)
        expect(board).to_be_visible()
        expect(live).to_have_css('background-color', rgb(canvas))
        assert token(board, '--club-primary') == primary
        assert family(board.locator('.broadcast-name')) == face
        rival = live.locator('.broadcast-team').filter(has_not_text=club)
        assert token(rival, '--club-primary') != primary
        expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    assert not errors, errors
    print(f'{club}: {scheme}, {face}, four colours, alternate kit, readable controls, live reload passed.', flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    exercise(browser, 'Lincoln Herons', 'Harbour Blue', 'Cinzel', True)
    exercise(browser, 'York Rooks', 'Court Plum', 'Chakra Petch', False)
    browser.close()
