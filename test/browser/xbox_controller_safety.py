"""Browser Gamepad API emulator, not Xbox SDK or physical hardware certification."""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:4173')
PAD = """(() => {
  let pads = Array.from({length:2}, (_, index) => ({ index, id:'Xbox Wireless Controller', mapping:'standard', connected:true,
    axes:[0,0,0,0], buttons:Array.from({length:17},()=>({pressed:false})) }));
  Object.defineProperty(navigator,'getGamepads',{value:()=>pads});
  const sample=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  window.padHold = async ([i, button, down]) => { pads[i].buttons[button].pressed=down; await sample(); };
  window.padDisconnect=async i=>{pads[i].connected=false; await sample();};
  window.padTap=async ([i,button])=>{await window.padHold([i,button,true]); await window.padHold([i,button,false]);};
  window.samplePad=sample;
})()"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox'])
    for width, height in [(1280, 720), (1920, 1080)]:
        page = browser.new_page(viewport={'width':width, 'height':height}, reduced_motion='reduce')
        errors=[]
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script(PAD)
        page.add_init_script("localStorage.setItem('hoop-dynasty-display-density','TV')")
        page.goto(URL)
        button=lambda name: page.get_by_role('button',name=name,exact=True)
        tap=lambda index,key: page.evaluate('args=>window.padTap(args)',[index,key])
        hold=lambda index,key,pressed: page.evaluate('args=>window.padHold(args)',[index,key,pressed])
        expect(button('New GM Career')).to_be_focused()
        page.evaluate('window.samplePad()')
        # The second controller owns navigation because the first controller is idle.
        tap(1,0)
        expect(page.get_by_role('heading',name='Create your manager')).to_be_focused()
        tap(1,3);expect(button('Confirm manager profile')).to_be_focused();tap(1,0)
        expect(button('BSBL · Great Britain')).to_be_focused()
        tap(0,0)  # do not choose Britain on the other person's button
        expect(button('BSBL · Great Britain')).to_be_focused()
        tap(1,0)
        offer=button('View club offer: Bristol Breakers')
        expect(offer).to_be_focused()
        # Keep A held on the backup when owner is unplugged. This must not open the offer.
        hold(0,0,True)
        page.evaluate('window.padDisconnect(1)')
        expect(offer).to_be_focused()
        page.evaluate('window.samplePad()')
        expect(offer).to_be_focused()
        hold(0,0,False)
        tap(0,0)
        expect(page.get_by_role('heading',name='Bristol Breakers',exact=True)).to_be_focused()
        button('Accept job').click()
        # The integrated Dashboard now keeps the opening decision on its own page.
        tabs=page.get_by_role('navigation',name='Dashboard sections')
        expect(tabs).to_be_visible()
        tabs.get_by_role('button',name='Opening lineup',exact=False).click()
        expect(page.locator('[data-opening-decision]')).to_be_visible()
        nav=page.get_by_role('navigation',name='Main navigation')
        def open_roster():
            group=nav.get_by_role('button',name='Squad',exact=True)
            expect(group).to_be_visible()
            if group.get_attribute('aria-expanded')=='false': group.click()
            expect(group).to_have_attribute('aria-expanded','true')
            nav.get_by_role('button',name='Roster',exact=True).click()
            expect(nav.get_by_role('button',name='Roster',exact=True)).to_have_attribute('aria-current','page')
        # On paged Roster the accordion already folds Front office; verify B still
        # navigates to Dashboard, independently of whether a hidden child is rendered.
        open_roster()
        front=nav.get_by_role('button',name='Front office',exact=True)
        if front.get_attribute('aria-expanded')=='true': front.click()
        expect(front).to_have_attribute('aria-expanded','false')
        expect(nav.get_by_role('button',name='Dashboard',exact=True)).to_be_hidden()
        tap(0,1)
        expect(nav.get_by_role('button',name='Dashboard',exact=True)).to_have_attribute('aria-current','page')
        # LB while current page is folded must focus a visible group toggle.
        open_roster()
        squad=nav.get_by_role('button',name='Squad',exact=True)
        squad.click(); expect(squad).to_have_attribute('aria-expanded','false')
        tap(0,4); expect(squad).to_be_focused()
        tap(0,0); expect(squad).to_have_attribute('aria-expanded','true')
        assert not errors, errors
        print(f'{width}×{height}: active pad ownership, held-button reconnect, Dashboard back and visible group focus passed.',flush=True)
        page.close()
    browser.close()
