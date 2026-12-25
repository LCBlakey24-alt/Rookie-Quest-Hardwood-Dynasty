"""No-scroll senior roster at 720p and 1080p, using actual web UI and synthetic gamepad."""
import os,re
from pathlib import Path
from playwright.sync_api import expect,sync_playwright
from gm_controller_reach import PAD
URL=os.environ.get('GAME_URL','http://127.0.0.1:4173')
CAPTURE=os.environ.get('ROSTER_SCREENSHOT_DIR')

# Do not hide overflow. Check the actual scroll extent, bounds, and action hit targets.
FITS="""() => {
  const root=document.scrollingElement, scope=document.querySelector('.roster-screen[data-paged]');
  if (!scope || root.scrollHeight>innerHeight+1 || root.scrollWidth>innerWidth+1 || root.scrollTop>1 || root.scrollLeft>1)
    return {width:root.scrollWidth,height:root.scrollHeight,y:root.scrollTop,viewport:[innerWidth,innerHeight],scope:!!scope};
  const elements=[...scope.querySelectorAll('button,select'),...document.querySelectorAll('.gm-continue-dock button,.sidebar .gm-nav-group-toggle')].filter(e=>!e.disabled && e.getClientRects().length>0);
  const problems=elements.flatMap(el=>{
    const r=el.getBoundingClientRect(), hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    return r.top<0||r.left<0||r.bottom>innerHeight+1||r.right>innerWidth+1||!(el===hit||el.contains(hit)) ? [el.getAttribute('aria-label')||el.textContent.trim()] : [];
  });
  return problems.length?{problems}:null;
}"""

def exercise(browser,w,h,density):
    page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce')
    errors=[]; page.on('pageerror',lambda error:errors.append(str(error)))
    page.add_init_script(PAD)
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density','{density}')")
    page.goto(URL)
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'): button(name).click()
    nav=page.get_by_role('navigation',name='Main navigation')
    expect(nav).to_be_visible()
    expect(nav.get_by_role('button',name='Dashboard',exact=True)).to_have_attribute('aria-current','page')
    expect(nav.get_by_role('button',name='Front office',exact=True)).to_have_attribute('aria-expanded','true')
    squad=nav.get_by_role('button',name='Squad',exact=True)
    if squad.get_attribute('aria-expanded')=='false':squad.click()
    expect(squad).to_have_attribute('aria-expanded','true')
    nav.get_by_role('button',name='Roster',exact=True).click()
    screen=page.locator('.roster-screen[data-paged]');expect(screen).to_be_visible()
    tabs=page.get_by_role('navigation',name='Roster sections')
    pages=page.get_by_role('navigation',name='Players pages')
    nextpg=pages.get_by_role('button',name='Next players')
    first=pages.get_by_role('button',name='Previous players')
    rows=screen.locator('[data-profile-player]')
    def fits():
        page.evaluate('window.scrollTo(0,0)')
        page.wait_for_function(f'()=>!({FITS})()',timeout=5000)
        assert page.evaluate(FITS) is None,page.evaluate(FITS)
    def capture(name):
        if not CAPTURE:return
        path=Path(CAPTURE);path.mkdir(parents=True,exist_ok=True)
        page.screenshot(path=path/f'{w}x{h}-{density.lower()}-{name}.png',full_page=False,animations='disabled')
    fits()
    capture('roster')
    total=int(re.findall(r'of (\d+)',pages.inner_text())[-1])
    ids=[]
    while True:
        ids.extend(rows.evaluate_all('items=>items.map(e=>e.dataset.profilePlayer)'))
        fits()
        if nextpg.is_disabled():break
        nextpg.focus();page.evaluate('window.padInput(0)')
    assert len(set(ids))==len(ids)==total,(ids,total)
    expect(first).to_be_focused()
    # Profile route deliberately has scrolling, but return preserves page and focus.
    origin=rows.first; selected=origin.get_attribute('data-profile-player');origin.click()
    page.get_by_role('button',name='Back to roster',exact=True).click()
    expect(screen.locator(f'[data-profile-player="{selected}"]')).to_be_focused();fits()
    screen.get_by_role('group',name='Filter roster').get_by_role('button',name='Starters').press('Enter')
    expect(pages).to_contain_text('Page 1 of');fits()
    for name in ('Summary','Strengths','Club history'):
        tabs.get_by_role('button',name=name,exact=True).press('Enter');fits();capture(name.lower().replace(' ','-'))
    history=page.get_by_role('navigation',name='History pages')
    while history.get_by_role('button',name='Next history').is_enabled():
        history.get_by_role('button',name='Next history').press('Enter');fits()
    # Bounded sidebar groups: open a different group then switch back; no scroll.
    front=nav.get_by_role('button',name='Front office',exact=True)
    front.press('Enter');expect(front).to_have_attribute('aria-expanded','true');fits()
    nav.get_by_role('button',name='Squad',exact=True).press('Enter');fits()
    button('Back to Dashboard').press('Enter');expect(nav.get_by_role('button',name='Dashboard',exact=True)).to_have_attribute('aria-current','page')
    assert not errors, errors
    print(f'{w}x{h} {density}: {total} unique players, filtered roster, profile return, summary, strengths, history pages and sidebar fit; playtest pad input passed.',flush=True)
    page.close()

def fallback(browser,w,h,text_size):
    page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce',is_mobile=w<=980,has_touch=w<=980)
    page.add_init_script(f"localStorage.setItem('hardwood-display-settings-v1',JSON.stringify({{textSize:{text_size}}}))")
    page.goto(URL)
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job'): button(name).click()
    expect(page.locator('.app-shell')).to_be_visible()
    nav=page.get_by_role('navigation',name='Main navigation')
    if w<=980:
        expect(button('Career menu')).to_be_visible()
        button('Career menu').click()
    expect(nav).to_be_visible()
    nav.get_by_role('button',name='Roster',exact=True).click()
    screen=page.locator('.roster-screen');expect(screen).to_be_visible();expect(screen).not_to_have_attribute('data-paged','true')
    count=screen.locator('[data-profile-player]').count();assert count>=10,count
    expect(screen.get_by_role('group',name='Filter roster').get_by_role('button',name='Starters')).to_be_visible()
    assert page.evaluate('document.documentElement.dataset.textSize')==str(text_size)
    page.close()
    print(f'{w}x{h}, {text_size}% text: full readable reflow fallback retains all {count} players.',flush=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    exercise(browser,1280,720,'Compact')
    exercise(browser,1920,1080,'TV')
    fallback(browser,915,412,100)
    fallback(browser,390,844,100)
    fallback(browser,1280,720,150)
    browser.close()
