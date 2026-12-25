"""Settings apply on the title, in a career and after a reload."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 360, 'height': 800}, reduced_motion='reduce')
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))
    def button(name):
        return page.get_by_role('button', name=name, exact=True)
    button('Settings').click()
    page.get_by_role('combobox', name='Brightness', exact=True).select_option('95')
    button('Warm').click()
    page.get_by_label('High contrast', exact=True).check()
    page.get_by_label('Play opening sequence on launch').uncheck()
    page.get_by_role('combobox', name='Text size', exact=True).select_option('200')
    expect(page.locator('html')).to_have_attribute('data-high-contrast', 'true')
    assert page.evaluate('getComputedStyle(document.documentElement).fontSize') == '28px'
    assert 'hd-tint-warm' in page.evaluate('getComputedStyle(document.documentElement).filter')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    selected = button('Warm')
    assert selected.evaluate('el => getComputedStyle(el).color') == 'rgb(11, 15, 21)'
    assert selected.evaluate('el => getComputedStyle(el).backgroundColor') == 'rgb(243, 246, 249)'
    if button('Enter full screen').count():
        button('Enter full screen').click()
        expect(button('Exit full screen')).to_be_visible()
        assert page.evaluate('document.fullscreenElement === document.documentElement')
        button('Exit full screen').click()
        expect(button('Enter full screen')).to_be_visible()
    # Licences: a file that cannot be read says so, and opening the section again retries.
    licences = page.locator('details:has(> summary:text-is("Open-source licences"))')
    page.route('**/legal/open-source-licences.txt', lambda route: route.abort())
    licences.locator('summary').click()
    expect(licences.get_by_role('status')).to_contain_text('could not be read')
    page.unroute('**/legal/open-source-licences.txt')
    licences.locator('summary').click(); licences.locator('summary').click()
    expect(licences.locator('pre')).to_contain_text('Permission is hereby granted, free of charge')
    for entry in ('react-dom ', 'fflate ', 'lucide-react ', 'scheduler ', 'interface-fonts/OFL-Inter.txt', 'LICENSES.chromium.html'):
        assert entry in licences.locator('pre').inner_text(), entry
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    button('Back to main menu').click()
    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    expect(page.get_by_role('region', name='Club calendar')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.set_viewport_size({'width': 1280, 'height': 720})
    button('Settings').click()
    dialog = page.get_by_role('dialog', name='Settings')
    expect(dialog.get_by_role('combobox', name='Text size', exact=True)).to_have_value('200')
    expect(dialog.get_by_role('combobox', name='Brightness', exact=True)).to_have_value('95')
    expect(dialog.get_by_label('High contrast')).to_be_checked()
    expect(dialog.get_by_label('Play opening sequence on launch')).not_to_be_checked()
    expect(dialog.get_by_role('button', name='Warm', exact=True)).to_have_attribute('aria-pressed', 'true')
    dialog.get_by_role('button', name='TV', exact=True).click()
    assert page.evaluate('getComputedStyle(document.documentElement).fontSize') == '40px'
    dialog.get_by_role('button', name='Done', exact=True).click()
    expect(button('Settings')).to_be_focused()
    page.reload()
    button('Settings').click()
    expect(button('TV')).to_have_attribute('aria-pressed', 'true')
    expect(page.get_by_label('Play opening sequence on launch')).not_to_be_checked()
    expect(page.get_by_label('High contrast')).to_be_checked()
    button('Restore default preferences').click()
    expect(page.get_by_label('High contrast')).not_to_be_checked()
    expect(page.get_by_role('combobox', name='Brightness', exact=True)).to_have_value('100')
    expect(button('Neutral')).to_have_attribute('aria-pressed', 'true')
    assert page.evaluate('getComputedStyle(document.documentElement).filter') == 'none'
    button('Back to main menu').click()
    button('Continue').click()
    expect(page.get_by_role('region', name='Club calendar')).to_be_visible()
    assert not errors, errors
    print('Title, full screen, mobile, TV, high contrast, tint, brightness, sizing, licences, career and reload passed.')
    browser.close()
