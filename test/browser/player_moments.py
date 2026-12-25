"""Compare selected personal replays to the actual exported tape, including an archived report."""
import io,json,os,re
from pathlib import Path
from PIL import Image
from playwright.sync_api import expect,sync_playwright
from gm_controller_reach import PAD

def positions(plays,side,player,kind):
 kinds={'make':'basket','rebound':'rebound','steal':'steal','block':'block','miss':'miss','turnover':'turnover','freeThrows':'freeThrows'}
 results=[]
 for ix,play in enumerate(plays):
  a=play['action'];same=a['side']==side
  actual=None
  if same and a['playerId']==player:actual=kinds.get(a['kind'])
  elif same and a['kind']=='make' and a.get('assistId')==player:actual='assist'
  elif not same and a.get('secondaryId')==player:actual={'block':'miss','steal':'turnover'}.get(a['kind'])
  if actual and (actual==kind or kind=='all'):results.append(ix)
 return results

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':1440,'height':980},reduced_motion='reduce',accept_downloads=True)
 p.add_init_script(PAD);p.set_default_timeout(60000)
 errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'))
 button=lambda name:p.get_by_role('button',name=name,exact=True)
 def route(group,name):
  nav=p.get_by_role('navigation',name='Main navigation')
  g=nav.get_by_role('button',name=group,exact=True)
  if g.get_attribute('aria-expanded')=='false':g.click()
  nav.get_by_role('button',name=name,exact=True).click()
 for name in ('New GM Career', 'Confirm manager profile','View club offer: Bristol Breakers','Accept job','Coach Live'):button(name).click()
 for _ in range(100):
  if button('View Results').count():break
  button('Advance to next period' if button('Advance to next period').count() else 'Play Next Minute').click()
 button('View Results').click();print('Played real match.',flush=True)
 expect(p.get_by_text('Saving career…',exact=True)).to_have_count(0)
 for name in ('Main menu','Load Game'):button(name).click()
 with p.expect_download() as download:button('Export Bristol Breakers').click()
 data=json.loads(Path(download.value.path()).read_bytes())
 game=next(row for row in reversed(data['results']) if row.get('liveReplay'))
 tape=game['liveReplay'];plays=[play for minute in tape['court']['minutes'] for play in minute['plays']]
 rows=[(side,row) for side in ('home','away') for row in game[side+'BoxScore']]
 button('Open Bristol Breakers').click();route('Competition','Results');print('Exported tape and reopened report.',flush=True)
 panel=p.get_by_role('region',name='Player moments',exact=True) if p.get_by_role('region',name='Player moments',exact=True).count() else p.get_by_role('article',name='Player moments',exact=True)
 replay=p.get_by_role('dialog',name='Match replay')
 def check_kind(kind,scope,render_3d=False):
  best_side,best=max(rows,key=lambda pair:len(positions(plays,pair[0],pair[1]['playerId'],kind)))
  expected=positions(plays,best_side,best['playerId'],kind)
  assert expected,kind
  scope.get_by_label('Player in this match').select_option(json.dumps([best['teamId'],best['playerId']],separators=(',',':')))
  scope.get_by_label('Moment type').select_option(kind)
  scope.get_by_label('Starting moment').select_option(str(expected[-1]))
  launch=scope.get_by_role('button',name=f'Watch {len(expected)} recorded '+('moment' if len(expected)==1 else 'moments'),exact=True)
  launch.click()
  expect(replay).to_have_attribute('data-player-moment-position',str(expected[-1]))
  expect(replay).to_have_attribute('data-player-moment',kind)
  expect(replay.get_by_label('Replay plays')).to_have_value('moments')
  expect(replay.get_by_label('Replay timeline')).to_have_attribute('max',str(len(expected)-1))
  expect(replay.locator('.player-moment-stamp')).to_contain_text(best['playerName'])
  expect(replay.locator('.player-moment-stamp')).to_contain_text(str(best['points'])+' PTS')
  # Verify both actual absolute tape position and original commentary after seek.
  expect(replay.locator('.court-kicker')).to_contain_text('Play '+str(expected[-1]+1))
  expect(replay.locator('.court-outcome p')).to_have_text(' · '.join(tape['lines'][plays[expected[-1]]['index']].split(' · ')[2:]))
  if len(expected)>1:
   replay.get_by_role('button',name='Previous play',exact=True).click()
   expect(replay).to_have_attribute('data-player-moment-position',str(expected[-2]))
   replay.get_by_role('button',name='Next play',exact=True).click()
  replay.get_by_label('Replay plays').select_option('all')
  expect(replay.get_by_label('Replay timeline')).to_have_value(str(expected[-1]))
  replay.get_by_label('Replay plays').select_option('moments')
  expect(replay).to_have_attribute('data-player-moment-position',str(expected[-1]))
  if render_3d:
   stage=replay.locator('.court-stage')
   lite=stage.get_by_role('button',name='Reduce 3D effects',exact=False)
   expect(lite).to_be_enabled();lite.click()
   expect(stage).to_have_attribute('data-dimension','3d',timeout=60000)
   canvas=stage.locator('.court-3d canvas')
   camera=stage.get_by_label('Court camera')
   pictures=[]
   expect(camera.locator('option[value=tactical]')).to_have_count(0)
   for value in ('broadcast',):
    camera.select_option(value);p.wait_for_timeout(350)
    shot=canvas.screenshot();pictures.append(shot)
    im=Image.open(io.BytesIO(shot)).convert('RGB').resize((64,36)).quantize(64).convert('RGB')
    assert len(im.getcolors())>12,'blank 3D recorded moment'
    expect(replay).to_have_attribute('data-player-moment-position',str(expected[-1]))
   assert len(pictures)==1, 'Base venue records only the main camera'
   stage.get_by_role('button',name='2D Court',exact=True).click()
   expect(stage).to_have_attribute('data-dimension','flat')
  p.keyboard.press('Escape');expect(replay).to_have_count(0);expect(launch).to_be_focused()
  print(f'Checked {kind}: {len(expected)} exact moments.',flush=True)
  return best
 chosen=check_kind('basket',panel,render_3d=True)
 for kind in ('rebound','assist','steal','block','miss','turnover','freeThrows'):check_kind(kind,panel)
 # The box-score row is a shortcut to the same review selector, not a different game.
 shortcut=p.get_by_role('button',name='Review moments for '+chosen['playerName'],exact=True).first
 shortcut.click()
 expect(panel.get_by_label('Player in this match')).to_have_value(json.dumps([chosen['teamId'],chosen['playerId']],separators=(',',':')))
 expect(panel.get_by_label('Player in this match')).to_be_focused()
 # Portrait replay stays usable without horizontal overflow.
 p.set_viewport_size({'width':390,'height':844})
 panel.get_by_label('Moment type').select_option('all')
 panel.get_by_role('button',name=re.compile(r'^Watch \d+ recorded moment')).click()
 assert replay.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
 p.keyboard.press('Escape')
 p.set_viewport_size({'width':1440,'height':980})
 # New Quick Sim must not borrow the previous match tape.
 route('Front office','Dashboard');button('Quick Sim My Next Game').click();route('Competition','Results')
 expect(panel).to_contain_text('Recorded court moments are unavailable for this match')
 expect(panel.get_by_role('button',name=re.compile(r'^Watch \d+ recorded moment'))).to_have_count(0)
 home=game['homeBoxScore'][0]['teamName'];away=game['awayBoxScore'][0]['teamName']
 report_btn=p.get_by_role('button',name=f"Match report · {home} {game['homeScore']}–{game['awayScore']} {away}",exact=True).first
 report_btn.click()
 report=p.get_by_role('dialog',name=f'Match report · {home} vs {away}')
 archived=report.get_by_role('article',name='Player moments',exact=True)
 check_kind('assist',archived)
 expect(report).to_be_visible();button('Close report').click();expect(report_btn).to_be_focused()
 assert not errors,errors
 b.close()
 print('Player moments: exact exported tape attribution in eight categories, 3D Lite recorded main camera and unavailable rig safeguard, 2D, box score selection, portrait, Quick Sim unavailable, archived report passed.',flush=True)
