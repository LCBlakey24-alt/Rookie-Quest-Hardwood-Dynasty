import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 for width,height in [(1280,720),(1024,600)]:
  p=b.new_page(viewport={'width':width,'height':height},reduced_motion='reduce');p.set_default_timeout(60000)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'),wait_until='domcontentloaded')
  button=lambda name:p.get_by_role('button',name=name,exact=True)
  button('Settings').click();button('Console').click();button('Back to main menu').click();button('New GM Career').click(); button('Confirm manager profile').click();button('View club offer: Bristol Breakers').click();button('Accept job').click()
  p.get_by_role('navigation',name='Main navigation').get_by_role('button',name='Tactics',exact=True).click()
  expect(p.get_by_role('region',name='Starting lineup and bench')).to_be_visible()
  board=p.locator('.lineup-board'); print(width,height,board.bounding_box(),flush=True)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  # The initial single-screen lineup needs all controls accessible within the actual viewport.
  expect(board.locator('.lineup-reserves')).to_be_in_viewport()
  assert board.evaluate('el=>Array.from(el.querySelectorAll("button:not([disabled])")).every(b=>{const r=b.getBoundingClientRect(); const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return top===b||b.contains(top)})'),"A lineup control is covered or off-screen"

  starter=board.locator('.lineup-court-players button').first;bench=board.locator('.lineup-bench-row button').first
  startername=starter.get_attribute('aria-label')[8:];benchname=bench.get_attribute('aria-label')[6:]
  starter.click();bench.click()
  expect(button('Starter '+benchname)).to_be_visible();expect(button('Bench '+startername)).to_be_visible()
  button('Manual minutes').click();expect(p.get_by_role('spinbutton',name=benchname+' expected minutes')).to_be_visible()
  button('Instructions').click();expect(p.get_by_role('combobox',name='Set play')).to_be_visible()
  button('Lineup').click();expect(board).to_be_visible()
  assert not errors,errors
  p.close()
 b.close()
