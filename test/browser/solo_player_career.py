"""Create, play, reload and finish a rookie season alongside a named GM save."""
import os
import re
from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1366, 'height': 900}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def solo():
        button('Solo Player Career').click()

    button('New GM Career').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    button('Main menu').click()
    solo()
    count = page.locator('.solo-faces img').evaluate_all('async imgs => {await Promise.all(imgs.map(i=>i.decode())); return new Set(imgs.map(i=>i.src)).size}')
    assert count == 6
    page.get_by_label('Player name').fill('Jules Rowan')
    page.get_by_label('Jersey number').fill('37')
    page.get_by_label('Position', exact=True).select_option('SF')
    button('Headshot 5').click()
    page.get_by_label('League', exact=True).select_option('BSBL')
    page.get_by_label('Club', exact=True).select_option(label='London Lionsgate')
    if output := os.getenv('SOLO_CREATOR_SCREENSHOT'):
        page.locator('.solo-card image').first.wait_for(state='attached')
        page.evaluate('document.fonts.ready')
        page.screenshot(path=output)
    button('Sign rookie contract').click()
    page.get_by_label('Practice focus').select_option('pass')
    page.get_by_label('Your offensive role').select_option('Lead Creator')
    practice = page.locator('.solo-prep small')
    before = int(re.search(r'(\d+) →', practice.inner_text()).group(1))
    play = button('Train & simulate fixture')
    button('Play to halftime').click()
    half = page.get_by_label('Halftime score').inner_text()
    page.reload()
    solo()
    page.get_by_role('button', name=re.compile('Jules Rowan')).click()
    expect(page.get_by_label('Halftime score')).to_have_text(half, use_inner_text=True)
    page.get_by_label('Your offensive role').select_option('Corner Spacer')
    button('Play second half').click()
    page.get_by_label('Practice focus').select_option('pass')
    expect(page.get_by_label('Latest player result')).to_contain_text('MIN')
    expect(practice).to_contain_text(str(before + 1) + ' →')
    page.get_by_text('Your uniforms', exact=True).click()
    button('Back').click()
    expect(page.locator('.kit-wordmark')).to_have_text(['ROWAN'] * 3)
    expect(page.locator('.kit-number')).to_have_text(['37'] * 3)
    button('Front').click()
    if output := os.getenv('SOLO_KIT_SCREENSHOT'):
        page.locator('.club-kit-studio').screenshot(path=output)
    page.get_by_text('Your uniforms', exact=True).click()
    page.reload()
    solo()
    page.get_by_role('button', name=re.compile('Jules Rowan')).click()
    expect(page.locator('.solo-stats')).to_contain_text('1/22')
    for width in [390, 320]:
        page.set_viewport_size({'width': width, 'height': 800})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.set_viewport_size({'width': 1366, 'height': 900})
    if output := os.getenv('SOLO_LOCKER_SCREENSHOT'):
        page.evaluate('document.fonts.ready')
        page.screenshot(path=output)
    for _ in range(21):
        play.click()
    expect(page.get_by_role('heading', name='Rookie season complete')).to_be_visible()
    page.get_by_text('Season game log', exact=True).click()
    expect(page.locator('.solo-log li')).to_have_count(22)
    assert any(re.search(r'\b[1-9]\d* MIN', row) for row in page.locator('.solo-log li small').all_text_contents())
    button('Player careers').click()
    button('Back to main menu').click()
    button('Continue').click()
    expect(page.locator('.gm-club-header')).to_contain_text('Bristol')
    button('Main menu').click()
    button('New GM Career').click()
    button('FPL · France').click()
    button('View club offer: Paris Signal').click()
    page.get_by_text(re.compile(r'^Full squad')).click()
    squad = page.locator('.offer-roster')
    expect(squad.locator('[data-portrait-kind="media-day"]')).to_have_count(1)
    generated = squad.locator('[data-portrait-kind="generated"]')
    expect(generated).to_have_count(2)
    for portrait in generated.all():
        expect(portrait.locator('image[href^="blob:"]')).to_have_attribute('opacity', '1')
    assert not errors, errors
    browser.close()
    print('Six headshots, personal kits, training, box scores, reload, 22-game season and GM save verified.')
