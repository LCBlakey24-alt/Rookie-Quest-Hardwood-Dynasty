"""Follow all ten Bristol players from compact roster portraits into their full dossiers."""
import os

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    portrait_requests = []
    errors = []
    page.on('request', lambda req: portrait_requests.append(req.url) if '/art/portraits/' in req.url else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    button('New GM Career').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    pending = []
    page.route('**/art/portraits/compact/mason-reid.webp', lambda route: pending.append(route))
    button('Roster').click()
    mason_row = button('Mason Reid')
    expect(mason_row.locator('[data-portrait-layer="illustration"]')).to_be_visible()
    # Keep the original seed visible while the packaged portrait is in flight.
    expect(mason_row.locator('image')).to_have_attribute('opacity', '0')
    assert len(pending) == 1
    pending[0].continue_()
    expect(mason_row.locator('image')).to_have_attribute('opacity', '1')
    page.unroute('**/art/portraits/compact/mason-reid.webp')
    rows = page.locator('[data-profile-player]')
    expect(rows).to_have_count(10)
    small = rows.locator('svg image')
    expect(small).to_have_count(10)
    files = small.evaluate_all("(images) => images.map(im => im.getAttribute('href'))")
    assert len(set(files)) == 10 and all('/portraits/compact/' in path for path in files)
    assert all('/compact/' in url for url in portrait_requests), portrait_requests

    for row, small_path in zip(rows.all(), files):
        name = row.get_attribute('aria-label')
        row.click()
        portrait = page.get_by_role('img', name=f'Portrait of {name}', exact=True)
        image = portrait.locator('image')
        expect(image).to_have_attribute('href', small_path.replace('/compact/', '/'))
        image.evaluate("""async node => {
          const asset = new Image();
          asset.src = node.getAttribute('href');
          await asset.decode();
          if (asset.naturalHeight < 300) throw Error('Dossier loaded a thumbnail');
        }""")
        button('Back to roster').click()
        expect(row).to_be_focused()

    # A missing individual image still leaves a visible player and an operable profile.
    page.route('**/art/portraits/compact/mason-reid.webp', lambda route: route.abort())
    page.reload()
    button('Continue').click()
    button('Roster').click()
    mason = button('Mason Reid')
    expect(mason.locator('svg')).to_be_visible()
    expect(mason.locator('svg image')).to_have_count(0)
    mason.click()
    expect(page.get_by_role('img', name='Portrait of Mason Reid').locator('image')).to_have_attribute('href', '/art/portraits/mason-reid.webp')
    assert not errors, errors
    browser.close()
    print('Ten compact Bristol heads, full dossiers, focus restoration, reload and missing thumbnail fallback passed.')
