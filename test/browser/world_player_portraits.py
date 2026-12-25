"""Render players from all 17 league directories and optionally capture a contact sheet of their actual game portraits."""
import os
import re
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width':1366,'height':900},reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(os.getenv('GAME_URL','http://127.0.0.1:3000'))
    def button(name):
        return page.get_by_role('button',name=name,exact=True)
    button('New GM Career').click(); button('Confirm manager profile').click()
    choices=page.locator('.competition-choice')
    expect(choices).to_have_count(17)
    samples=[]
    for i in range(17):
        choice=choices.nth(i)
        league=choice.locator('strong').inner_text()
        choice.click()
        offer=page.get_by_role('button',name=re.compile('^View club offer:')).nth(1)
        team=offer.get_attribute('aria-label').split(': ',1)[1]
        offer.click()
        page.get_by_text(re.compile('^Full squad')).click()
        squad=page.locator('.offer-roster')
        players=squad.locator('svg.player-portrait')
        expect(players.first).to_be_attached()
        roster_size=int(re.search(r'\d+', page.get_by_text(re.compile('^Full squad')).inner_text()).group())
        expect(players).to_have_count(roster_size)
        # Authored media-day photographs and rendered world composites must all decode.
        expect(squad.locator('svg image[opacity="1"]')).to_have_count(players.count(),timeout=20000)
        generated=squad.locator('svg[data-portrait-kind="generated"]')
        assert generated.count()>0
        face=generated.nth(i%generated.count())
        expect(face).to_have_attribute('data-portrait-key',re.compile('^studio-bank2-'))
        portrait=face.evaluate("""async svg => {
          const clone=svg.cloneNode(true);
          const img=clone.querySelector('image');
          const blob=await (await fetch(img.getAttribute('href'))).blob();
          img.setAttribute('href',await new Promise(resolve=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.readAsDataURL(blob)}));
          clone.setAttribute('width',120);clone.setAttribute('height',144);
          return clone.outerHTML;
        }""")
        name=face.locator('..').locator('strong').inner_text()
        samples.append({'league':league,'team':team,'name':name,'svg':portrait})
        button('Back to clubs').click()
    assert not errors,errors
    if destination:=os.getenv('WORLD_PORTRAITS_SCREENSHOT'):
        page.set_content("""<style>*{box-sizing:border-box}body{margin:0;background:#101925;color:#ecf0f3;font:15px system-ui}section{padding:25px;max-width:1100px}h1{margin:0 0 17px;font-size:30px}main{display:grid;grid-template-columns:repeat(6,1fr);gap:9px}article{min-width:0;background:#1e2c3d;padding:8px}svg{display:block;margin:auto}strong,small{display:block}small{color:#ced5dd}</style><section><h1>Hardwood Dynasty · World rosters</h1><main></main></section>""")
        page.evaluate("""samples=>samples.forEach(s=>{
          const card=document.createElement('article');card.innerHTML=s.svg;
          for(const [tag,text] of [['strong',s.name],['small',s.league+' · '+s.team]]){const e=document.createElement(tag);e.textContent=text;card.appendChild(e)}
          document.querySelector('main').appendChild(card);
        })""",samples)
        page.locator('section').screenshot(path=str(Path(destination)))
    print('World photographic portraits rendered for squads in all 17 playable leagues.')
    browser.close()
