"""The live match fills the screen it is on: score, controls and the whole court are in view together at desktop,
TV and Steam Deck sizes, with the mouse and with a pad, and autosaves never move it. Uses disposable fictional careers.
Run against a built preview: GAME_URL=http://127.0.0.1:4173 python test/browser/live_match_fit.py"""
import os
from playwright.sync_api import expect, sync_playwright
from gm_controller_reach import PAD, URL

BOXES = """() => {
  const box = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, width: r.width }; };
  const prompts = document.querySelector('.hd-prompt-bar');
  return { score: box('.broadcast-desk'), court: box('.court-angle'), stage: box('.court-stage'), page: box('.live-coaching-page'),
    floor: prompts?.getClientRects().length ? prompts.getBoundingClientRect().top : innerHeight, sideways: document.documentElement.scrollWidth - innerWidth };
}"""


# Every frame: where the court sits on the page, and how many autosaves have shown their note.
WATCH = """() => {
  const seen = window.steady = { places: new Set(), saves: 0 };
  let saving = false;
  (function look() {
    const now = [...document.querySelectorAll('[role="status"]')].some(note => note.textContent === 'Saving career…');
    if (now && !saving) seen.saves++;
    saving = now;
    seen.places.add(Math.round(document.querySelector('.court-stage').getBoundingClientRect().top + scrollY));
    requestAnimationFrame(look);
  })();
}"""


def fits(browser, width, height, layout, pad, least):
    page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
    page.set_default_timeout(20000)
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    if pad:
        page.add_init_script(PAD)
    page.goto(URL)
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    for name in ('New GM Career', 'Confirm manager profile', 'View club offer: Bristol Breakers', 'Accept job', 'Coach Live'):
        button(name).click()
    if pad:
        button('Tip Off').focus()
        page.evaluate('window.padInput(0)')
        expect(page.locator('.hd-prompt-bar')).to_be_visible()
    else:
        button('Tip Off').click()
    expect(page.locator('.broadcast-state')).to_have_text('Playing')
    page.wait_for_function("document.querySelector('.broadcast-desk').getBoundingClientRect().top < 40")
    seen = page.evaluate(BOXES)
    where = f'{width}x{height} {layout}{" pad" if pad else ""}: {seen}'
    assert seen['score']['top'] >= -1 and seen['court']['bottom'] <= seen['floor'] + 1, 'the court is cut off at ' + where
    assert seen['court']['width'] >= least, 'the court is too small at ' + where
    assert seen['sideways'] <= 0, where
    page.evaluate(WATCH)
    page.wait_for_function('window.steady.saves >= 2', timeout=60000)
    places = page.evaluate('[...window.steady.places]')
    assert len(places) == 1, f'an autosave moved the court between {places} at {where}'
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for size in ((1920, 1080, 'Compact', False, 1250), (1920, 1080, 'TV', True, 1000), (1280, 800, 'TV', True, 680),
                 (1280, 720, 'TV', False, 600), (1366, 768, 'Normal', False, 820), (2560, 1440, 'TV', True, 1450)):
        fits(browser, *size)
    browser.close()
print('Live match: score, controls and the whole court are in view together at six screen sizes, with mouse and pad, and autosaves leave it still.')
