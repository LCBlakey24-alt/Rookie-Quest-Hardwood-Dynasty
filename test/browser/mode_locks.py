"""Verify the public launch menu's real disabled mode controls and entry guard."""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173').rstrip('/')
LOCKS = ('Player Mode', 'GM Career Mode', 'Player Career Mode', 'GM Multiplayer', 'Player Multiplayer')
PAD = """(() => {
  const pad = {id: 'Xbox Wireless Controller', connected: true, mapping: 'standard',
    axes: [0,0], buttons: Array.from({length:16},()=>({pressed:false}))};
  Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
  window.modePad = async index => {
    const frames = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    pad.buttons[index].pressed = true; await frames();
    pad.buttons[index].pressed = false; await frames();
  };
})()"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for width, height in [(1280,720),(1920,1080),(390,844),(844,390)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce', has_touch=width<900)
        page.add_init_script(PAD)
        page.add_init_script("""if (!localStorage.getItem('hardwood-solo-v1:locked-save'))
          localStorage.setItem('hardwood-solo-v1:locked-save','existing QA save');""")
        errors = []
        page.on('pageerror',lambda error: errors.append(str(error)))
        def check():
            expect(page.get_by_role('heading', name='GM Mode Available now')).to_be_visible()
            expect(page.get_by_role('button',name='New GM Career',exact=True)).to_be_enabled()
            future = page.get_by_role('region',name='Upcoming game modes')
            expect(future.get_by_role('button')).to_have_count(5)
            for label in LOCKS:
                card = future.get_by_role('button',name=f'{label} — Coming Soon',exact=True)
                expect(card).to_be_disabled()
                expect(card).to_contain_text('Coming Soon')
                card.evaluate("el => {el.click();el.dispatchEvent(new MouseEvent('click',{bubbles:true}));el.focus();}")
                assert not card.evaluate('el=>document.activeElement===el'), label
                expect(page.locator('.solo-screen')).to_have_count(0)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            assert page.evaluate("localStorage.getItem('hardwood-solo-v1:locked-save')") == 'existing QA save'
        page.goto(URL)
        check()
        if width>=844:
            assert page.evaluate("document.documentElement.scrollHeight <= innerHeight+1"), (width,height)
        for _ in range(9):
            page.keyboard.press('Tab')
            assert not page.evaluate("document.activeElement.matches('.hd-mode-card')"), 'keyboard reached locked mode'
        for index in (13,15,13,14,12,15,13):
            page.evaluate('i => window.modePad(i)',index)
            assert not page.evaluate("document.activeElement.matches('.hd-mode-card')"), 'controller reached locked mode'
        # Unsupported paths/query/hash do not enter any unreleased mode. Public shipping build has no route into Solo.
        if width==1280:
            for suffix in ['/solo', '/player', '/gm-career', '/player-career', '/gm-multiplayer', '/player-multiplayer', '/?mode=solo', '/#solo']:
                page.goto(URL+suffix)
                check()
        page.goto(URL)
        if os.getenv('MODE_SCREENSHOT_DIR'):
            page.screenshot(path=os.path.join(os.environ['MODE_SCREENSHOT_DIR'],f'modes-{width}x{height}.png'),full_page=True)
        page.get_by_role('button',name='New GM Career',exact=True).click(); page.get_by_role('button',name='Confirm manager profile',exact=True).click()
        expect(page.get_by_role('button',name='View club offer: Bristol Breakers')).to_be_visible()
        page.get_by_role('button',name='View club offer: Bristol Breakers').click()
        page.get_by_role('button',name='Accept job',exact=True).click()
        expect(page.locator('.gm-club-header')).to_contain_text('Bristol Breakers')
        page.reload()
        expect(page.get_by_role('button',name='Continue',exact=True)).to_be_visible()
        check()
        if width>=844:
            assert page.evaluate("document.documentElement.scrollHeight <= innerHeight+1"), (width,height,'continue')
        assert not errors,errors
        page.close()
        print(f'{width}×{height}: five locked modes, GM entry, save preservation and keyboard/controller focus passed',flush=True)
    browser.close()
