import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1280,'height':720},reduced_motion='reduce');p.set_default_timeout(60000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'))
 button=lambda n:p.get_by_role('button',name=n,exact=True)
 for n in ['New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live']:button(n).click()
 p.get_by_label('Playback speed').select_option('Slow')
 button('Tip Off').click()
 expect(button('Pause and Coach')).to_be_visible()
 for name in ['Pace','Offence','Defence','Rebounding','Playback speed']:
  expect(p.get_by_role('combobox',name=name,exact=True)).to_be_enabled()
 pace=p.get_by_role('combobox',name='Pace',exact=True);defence=p.get_by_role('combobox',name='Defence',exact=True)
 nextpace=next(v for v in pace.locator('option').all_text_contents() if v!=pace.input_value())
 newdefence=next(v for v in defence.locator('option').all_text_contents() if v!=defence.input_value())
 pace.select_option(nextpace);defence.select_option(newdefence)
 expect(button('Pause and Coach')).to_be_visible()
 # Wait for engine's next-minute change text, not merely the dropdown display.
 p.clock.install()
 for _ in range(15):
  p.clock.fast_forward(3500)
  if p.get_by_text('Pace switched to '+nextpace,exact=False).count() and p.get_by_text('Defence switched to '+newdefence,exact=False).count():break
 expect(p.get_by_text('Pace switched to '+nextpace,exact=False).first).to_be_visible()
 expect(p.get_by_text('Defence switched to '+newdefence,exact=False).first).to_be_visible()
 expect(pace).to_have_value(nextpace);expect(defence).to_have_value(newdefence)
 assert not errors,errors
 print('Live playback stayed running, tactical selections applied to next minute, and no page errors.')
 b.close()
