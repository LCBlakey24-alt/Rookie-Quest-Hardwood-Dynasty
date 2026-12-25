import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':915,'height':412},is_mobile=True,has_touch=True,reduced_motion='reduce')
 p.set_default_timeout(60000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(os.getenv('GAME_URL','http://127.0.0.1:4232'))
 button=lambda n:p.get_by_role('button',name=n,exact=True)
 for n in ['New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live']:button(n).click()
 p.locator('.match-view').get_by_role('button',name='Shot chart',exact=False).click()
 chart=p.get_by_role('region',name='Live shot chart');expect(chart).to_be_visible()
 expect(chart.get_by_text('No field-goal attempts shown yet.')).to_be_visible()
 assert chart.locator('[data-shot-index]').count()==0
 button('Full court').click();expect(chart).to_be_visible()
 button('Play Next Minute').click()
 expect(chart.locator('[data-shot-index]').first).to_be_visible(timeout=60000)
 count=chart.locator('[data-shot-index]').count()
 assert count>0
 assert chart.locator('[data-shot-index] title').first.text_content()
 # The complete recorded list and schematic markers are filterable by team and player.
 chart.get_by_label('Team').select_option('home')
 home_count=chart.locator('[data-shot-index]').count()
 chart.get_by_label('Team').select_option('away')
 away_count=chart.locator('[data-shot-index]').count()
 assert home_count+away_count==count
 chart.get_by_label('Team').select_option('both')
 p.screenshot(path='../hardwood-audit-evidence/match-first-shot-chart-915.png')
 chart.get_by_text('Shot-by-shot list',exact=False).click()
 expect(chart.locator('.live-shot-list li').first).to_be_visible()
 before=p.locator('.broadcast-board').inner_text()
 chart.get_by_role('button',name='Return to court',exact=True).click()
 expect(p.locator('.court-stage')).to_be_visible()
 assert p.locator('.broadcast-board').inner_text()==before
 assert not errors,errors
 print('No unrevealed shots at tip-off, real markers after minute, team filters partition shots, player attribution and mode switch preserve score.')
 b.close()
