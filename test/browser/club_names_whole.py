"""No club's name is cut in the middle of a word when choosing a club, in every league and at four screen shapes.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/club_names_whole.py"""
import os
from playwright.sync_api import sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
CUT = """() => [...document.querySelectorAll('.team-select-card .club-wordmark-name')].filter(name => {
  const text = name.firstChild;
  return [...text.data.matchAll(/[^\\s-]+/g)].some(word => {
    const range = document.createRange();
    range.setStart(text, word.index); range.setEnd(text, word.index + word[0].length);
    return new Set([...range.getClientRects()].map(line => Math.round(line.top))).size > 1;
  });
}).map(name => name.textContent)"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    clubs = 0
    for width, height, layout in ((1920, 1080, 'Compact'), (1920, 1080, 'TV'), (1280, 800, 'TV'), (390, 844, 'Normal')):
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        page.set_default_timeout(15000)
        page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
        page.add_init_script("window.problems = []; addEventListener('error', event => problems.push(event.message))")
        page.goto(URL)
        page.get_by_role('button', name='New GM Career', exact=True).click(); page.get_by_role('button', name='Confirm manager profile', exact=True).click()
        leagues = page.locator('.competition-choice')
        page.locator('.team-select-card').first.wait_for()
        for index in range(leagues.count()):
            if not leagues.nth(index).is_visible():
                page.locator('#competition-current').click()
            leagues.nth(index).click()
            page.wait_for_function(f"document.querySelectorAll('.competition-choice')[{index}].ariaPressed === 'true'")
            clubs += page.locator('.team-select-card').count()
            # The lettering of each club loads when it is first drawn, and the name is then fitted again.
            page.wait_for_function(f'({CUT})().length === 0', timeout=8000)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width, height, layout)
        page.set_viewport_size({'width': width - 80, 'height': height})
        page.wait_for_function(f'({CUT})().length === 0', timeout=8000)
        # The desktop game writes every one of these to its problem log.
        assert page.evaluate('problems') == [], page.evaluate('problems')
        page.close()
    assert clubs >= 4 * 150, clubs
    browser.close()
print(f'Club names: {clubs} names drawn in 17 leagues at four screen shapes, none cut inside a word.')
