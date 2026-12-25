"""Check the complete Bristol and Orlando media-day rosters and their full player dossiers.
Face images are matched by their portraits path: kit thumbnails and crests now sit inside the same portrait SVG."""
import os

from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def verify_club(browser, club, squad_size):
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    portrait_requests = []
    errors = []
    page.on('request', lambda req: portrait_requests.append(req.url) if '/art/portraits/' in req.url else None)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    if club == 'Orlando Comets':
        button(page, 'NABL · US & Canada').click()
    button(page, f'View club offer: {club}').click()
    button(page, 'Accept job').click()
    # The offer shows three large faces. From here on every face is a small one until a profile opens.
    portrait_requests.clear()

    pending = []
    mason_path = '**/art/portraits/compact/mason-reid.webp'
    if club == 'Bristol Breakers':
        page.route(mason_path, lambda route: pending.append(route))
    button(page, 'Roster').click()
    if club == 'Bristol Breakers':
        mason = button(page, 'Mason Reid')
        expect(mason.locator('[data-portrait-layer="illustration"]')).to_be_visible()
        expect(mason.locator('image[href*="/portraits/"]')).to_have_attribute('opacity', '0')
        assert len(pending) == 1
        pending[0].continue_()
        expect(mason.locator('image[href*="/portraits/"]')).to_have_attribute('opacity', '1')
        page.unroute(mason_path)

    rows = page.locator('[data-profile-player]')
    expect(rows).to_have_count(squad_size)
    expect(rows.locator('svg image[opacity="1"]')).to_have_count(squad_size)
    files = rows.locator('svg image[href*="/portraits/"]').evaluate_all("(images) => images.map(im => im.getAttribute('href'))")
    assert len(set(files)) == squad_size and all('/portraits/compact/' in path for path in files)
    assert all('/compact/' in url for url in portrait_requests), portrait_requests

    for row, small_path in zip(rows.all(), files):
        player = row.get_attribute('aria-label')
        assert small_path.endswith('/' + player.lower().replace(' ', '-') + '.webp'), (player, small_path)
        row.click()
        portrait = page.get_by_role('img', name=f'Portrait of {player}', exact=True)
        image = portrait.locator('image[href*="/portraits/"]')
        expect(image).to_have_attribute('href', small_path.replace('/compact/', '/'))
        expect(image).to_have_attribute('opacity', '1')
        image.evaluate("""async node => {
          const asset = new Image();
          asset.src = node.getAttribute('href');
          await asset.decode();
          if (asset.naturalHeight < 300) throw Error('Dossier loaded a thumbnail');
        }""")
        button(page, 'Back to roster').click()
        expect(row).to_be_focused()

    if club == 'Bristol Breakers':
        # A missing compact image still leaves the player visible and the dossier operable.
        page.route(mason_path, lambda route: route.abort())
        page.reload()
        button(page, 'Continue').click()
        button(page, 'Roster').click()
        mason = button(page, 'Mason Reid')
        expect(mason.locator('[data-portrait-layer="illustration"]')).to_be_visible()
        expect(mason.locator('svg image[href*="/portraits/"]')).to_have_count(0)
        mason.click()
        expect(page.get_by_role('img', name='Portrait of Mason Reid').locator('image[href*="/portraits/"]')).to_have_attribute('href', '/art/portraits/mason-reid.webp')
    assert not errors, errors
    page.close()
    print(f'{club}: all {squad_size} compact heads and full dossiers passed with keyboard focus restored.')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    verify_club(browser, 'Bristol Breakers', 10)
    verify_club(browser, 'Orlando Comets', 12)
    browser.close()
