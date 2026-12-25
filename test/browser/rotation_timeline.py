"""Rotation timeline with real touch navigation, feasible minutes, persistence and viewport bounds."""
import os
from playwright.sync_api import sync_playwright,expect
URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
os.makedirs('/tmp/hardwood-rotation-previews',exist_ok=True)
layout_failures=[]
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width,height,touch in [(1280,720,False),(1920,1080,False),(844,390,False),(844,390,True)]:
  page=browser.new_page(viewport={'width':width,'height':height},reduced_motion='reduce',has_touch=touch)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(URL)
  def button(name): return page.get_by_role('button',name=name,exact=True)
  def activate(control):
   if touch:control.tap()
   else:control.click()
  for name in ('New GM Career','Confirm manager profile','View club offer: Bristol Breakers','Accept job'):activate(button(name))
  def playbook():
   nav=page.get_by_role('navigation',name='Main navigation')
   menu=page.locator('button.gm-mobile-menu')
   try:
    # Wait for React to mount the career shell before inspecting its responsive nav.
    expect(page.locator('.gm-career-view')).to_be_visible()
    if touch:expect(menu).to_be_visible()
    if menu.is_visible():
     if menu.get_attribute('aria-expanded')!='true':activate(menu)
     expect(menu).to_have_attribute('aria-expanded','true')
    expect(nav).to_be_visible()
    group=nav.get_by_role('button',name='Squad',exact=True)
    tactics=nav.get_by_role('button',name='Tactics',exact=True)
    if touch:expect(group).to_be_visible()
    if group.is_visible() and group.get_attribute('aria-expanded')!='true':
     activate(group)
     expect(group).to_have_attribute('aria-expanded','true')
    expect(tactics).to_be_visible()
    activate(tactics)
    if touch:expect(menu).to_have_attribute('aria-expanded','false')
    expect(button('Lineup')).to_be_visible()
    return page.locator('.tactics-screen')
   except Exception:
    page.screenshot(path=f'/tmp/hardwood-rotation-previews/nav-failure-{width}x{height}-{touch}.png')
    print('Navigation diagnostic',page.locator('.sidebar').evaluate("""el=>({classes:el.className,menu:el.querySelector('.gm-mobile-menu')?.getAttribute('aria-expanded'),groups:[...el.querySelectorAll('.gm-nav-group')].map(g=>({name:g.getAttribute('aria-label'),collapsed:g.dataset.groupCollapsed,button:g.querySelector('.gm-nav-group-toggle')?.getBoundingClientRect().height,items:[...g.querySelectorAll('.nav-item')].map(b=>({name:b.getAttribute('aria-label'),visible:!!b.getClientRects().length}))}))})"""),flush=True)
    raise
  def bounded(box,label):
   page.evaluate('window.scrollTo(0,0)')
   page.wait_for_timeout(80)
   page.screenshot(path=f'/tmp/hardwood-rotation-previews/{label}-{width}x{height}-{touch}.png')
   try:
    r=box.bounding_box()
    assert r and r['x']>=-1 and r['y']>=-1 and r['x']+r['width']<=width+1 and r['y']+r['height']<=height+1,(label,width,height,touch,r)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),label
    for control in box.locator('button:visible, select:visible, input:visible, a:visible').all():
     c=control.bounding_box()
     assert c and c['x']>=-1 and c['y']>=-1 and c['x']+c['width']<=width+1 and c['y']+c['height']<=height+1,(label,c)
     if control.is_enabled():assert control.evaluate('el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}'),(label,'covered control',control.get_attribute('aria-label') or control.inner_text(),c)
     if touch and control.evaluate('e=>e.matches("button, select, input[type=number]")'):assert c['height']>=43.5,(label,control.get_attribute('aria-label') or control.inner_text(),c)
    assert page.evaluate('scrollY')==0,label
    assert page.evaluate('document.documentElement.scrollHeight<=innerHeight+1'),(label,width,height,touch,page.evaluate('document.documentElement.scrollHeight'))
   except AssertionError as err:
    report=(width,height,touch,label,str(err));layout_failures.append(report);print('LAYOUT FAILURE',report,flush=True)
  box=playbook()
  court=page.get_by_role('img',name='FIBA regulation basketball court')
  expect(court).to_be_visible()
  expect(page.get_by_role('button',name='Starter ',exact=False)).to_have_count(5)
  rect=court.bounding_box()
  assert 1.70 < rect['width']/rect['height'] < 1.90,rect
  bounded(box,'lineup')
  # A center-hit alone missed overlapping 44px starter cards. Require every
  # marker to be within the court, distinct and hit-testable at all quadrants.
  markers=page.get_by_role('button',name='Starter ',exact=False)
  marker_errors=markers.evaluate_all("""els=>{
   const bounds=els[0].closest('.lineup-full-court').getBoundingClientRect()
   const rs=els.map(el=>el.getBoundingClientRect()),errors=[]
   rs.forEach((r,i)=>{
    if(r.left<bounds.left-1||r.right>bounds.right+1||r.top<bounds.top-1||r.bottom>bounds.bottom+1)errors.push(['outside court',i])
    rs.slice(i+1).forEach((s,j)=>{
     if(Math.min(r.right,s.right)-Math.max(r.left,s.left)>0.5&&Math.min(r.bottom,s.bottom)-Math.max(r.top,s.top)>0.5)errors.push(['overlap',i,i+j+1])
    })
    for(const x of [.2,.8])for(const y of [.2,.8]){
     const hit=document.elementFromPoint(r.left+x*r.width,r.top+y*r.height)
     if(hit!==els[i]&&!els[i].contains(hit))errors.push(['covered quadrant',i,x,y])
    }
   })
   return errors
  }""")
  assert not marker_errors,(width,height,touch,marker_errors)
  activate(markers.first)
  expect(markers.first).to_have_attribute('aria-pressed','true')
  activate(markers.first)
  expect(markers.first).to_have_attribute('aria-pressed','false')
  if height<500:
   activate(button('Reserves'));bounded(box,'reserves')
   activate(button('Bench'));bounded(box,'bench')
  activate(button('Manual minutes'))
  entry=page.get_by_role('spinbutton',name=' expected minutes',exact=False).first
  expect(entry).to_be_visible()
  entry.fill('12');entry.press('Tab')
  expect(page.get_by_text('200/200 minutes',exact=True)).to_be_visible()
  bounded(box,'manual-minutes')
  activate(button('Timeline'))
  activate(button('Generate from minutes'))
  chart=page.get_by_label('Planned on-court minutes')
  expect(chart).to_be_visible()
  expect(page.get_by_text('40 minutes · 200 player-minutes',exact=True)).to_be_visible()
  bounded(box,'timeline-chart')
  activate(button('Q2'))
  activate(button('Edit stint'))
  outgoing=page.get_by_label('Scheduled outgoing player')
  incoming=page.get_by_label('Scheduled incoming player')
  outgoing.select_option(index=1)
  incoming.select_option(index=1)
  bounded(box,'timeline-editor')
  activate(button('Apply stint'))
  expect(page.get_by_role('status').filter(has_text='Rotation updated')).to_be_visible()
  bounded(box,'timeline-applied')
  page.reload();activate(button('Continue'))
  box=playbook();activate(button('Timeline'))
  expect(page.get_by_label('Planned on-court minutes')).to_be_visible()
  bounded(box,'timeline-reloaded')
  activate(button('Club controls'))
  expect(page.locator('.gm-continue-dock button').first).to_be_visible()
  activate(button('Timeline'));bounded(box,'timeline-return')
  assert not errors,errors
  page.close()
  print(f'Rotation planner {width}x{height} touch={touch}: 200 minutes, chart swap, persisted rotation and viewport bounds.')
 browser.close()
assert not layout_failures,layout_failures
