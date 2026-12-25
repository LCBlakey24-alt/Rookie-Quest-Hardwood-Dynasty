"""Restore the Bristol-specific design checks from old draft #173, on the modern kit renderer.

The regular path uses an actual manager/club offer and real roster names. The long
surname and number samples are explicitly synthetic SVG typography stress inputs;
they are not player edits, squad numbers, nor saved careers.
"""
import os
from playwright.sync_api import expect,sync_playwright

URL=os.getenv('GAME_URL','http://127.0.0.1:4173')
CHECK="""(figures,front) => figures.map(figure => {
 const word=figure.querySelector('[data-layer="wordmark"]'),number=figure.querySelector('[data-layer="number"]');
 const w=word.getBBox(),n=number.getBBox();
 const within=b=>b.width>0&&b.height>0&&b.x>=12&&b.x+b.width<=268&&b.y>=0&&b.y+b.height<=347;
 const crest=figure.querySelector('[data-layer="crest"]');
 const crestBox=crest?.getBBox(),crestTransform=crest?.transform.baseVal.consolidate()?.matrix;
 const crestBottom=crestBox&&crestTransform?crestBox.y+crestBox.height+crestTransform.f:null;
 return {word:word.textContent.trim(),number:number.textContent.trim(),valid:within(w)&&within(n)&&w.y+w.height<n.y&&(!front||crestBottom===null||crestBottom<w.y),
     wordBox:[w.x,w.y,w.width,w.height],numberBox:[n.x,n.y,n.width,n.height],crestBottom};
})"""

def check_geometry(tailored,front):
    result=tailored.evaluate_all(CHECK,front)
    assert len(result)==2 and all(r['valid'] for r in result),result
    return result

def exercise(browser,w,h,touch=False):
    page=browser.new_page(viewport={'width':w,'height':h},reduced_motion='reduce',has_touch=touch,is_mobile=touch)
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(URL)
    button=lambda name:page.get_by_role('button',name=name,exact=True)
    button('New GM Career').click()
    button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    offer=page.get_by_role('region',name='Club offer')
    tabs=page.get_by_role('navigation',name='Club offer sections')
    if tabs.is_visible():
        tabs.get_by_role('button',name='Kits',exact=True).click()
    else:
        offer.locator('details.club-kit-preview > summary').click()
    studio=offer.locator('.club-kit-studio')
    expect(studio).to_be_visible()
    figures=studio.locator('.club-kits figure')
    tailored=studio.locator('.club-kits figure[data-tailored-kit="bristol"]')
    expect(figures).to_have_count(3)
    expect(tailored).to_have_count(2)
    assert tailored.locator('figcaption strong').all_text_contents()==['Home','Away']
    expect(tailored.locator('[data-kit-woven-patch]')).to_have_count(2)
    expect(figures.locator('[data-uniform-source="stock"]')).to_have_count(3)
    # Every image points to its real shipped stock asset; verify HTTP and real bitmap decoding.
    assert page.evaluate("""async images=> (await Promise.all(images.map(async path=>{
     const img=new Image();img.src=path;try {await img.decode();return img.naturalWidth>0&&img.naturalHeight>0;}catch{return false;}
    }))).every(Boolean)""",figures.locator('[data-uniform-source="stock"]').evaluate_all('nodes=>nodes.map(n=>n.href.baseVal)'))
    assert page.evaluate("""async ()=> {
     const face=new Set([...await document.fonts.load('italic 25px "Bristol Kit Serati"'),...await document.fonts.load('66px "Bristol Kit Fulbo"')].map(x=>x.family.replace(/['"]/g,'')));
     return face.has('Bristol Kit Serati')&&face.has('Bristol Kit Fulbo');
    }"""),'Local kit faces did not load'
    # Real front overlay and real roster-dependent back.
    check_geometry(tailored,True)
    button('Back').click()
    picker=studio.get_by_label('Preview surname')
    expect(picker).to_be_visible()
    options=picker.locator('option')
    assert options.count()>1
    picker.select_option(index=1)
    chosen=picker.locator('option:checked').inner_text().strip().split()[-1].upper()
    expect(tailored.locator('[data-layer="wordmark"] textPath')).to_have_count(2)
    assert tailored.locator('[data-layer="wordmark"] textPath').all_text_contents()==[chosen,chosen]
    actual=check_geometry(tailored,False)
    # Stress the currently emitted SVG using the same 144-unit fitting policy as the
    # modern component for >7-character names. Restore the DOM before any further UI steps.
    samples=tailored.evaluate_all("""figures=>{
      const output=[];
      for(const figure of figures){
        const name=figure.querySelector('[data-layer="wordmark"]'),path=name.querySelector('textPath'),number=figure.querySelector('[data-layer="number"]');
        const original={name:path.textContent,number:number.textContent,length:name.getAttribute('textLength')};
        try {
          name.setAttribute('textLength','144');path.textContent='MONTGOMERYWORTHINGTO';
          for(const sample of ['00','11','24','88','99']){
            number.textContent=sample;
            const w=name.getBBox(),n=number.getBBox(),letters=path.getNumberOfChars();
            output.push({sample,letters,word:[w.x,w.y,w.width,w.height],number:[n.x,n.y,n.width,n.height],
              ok:letters===20&&w.width>0&&n.width>0&&w.x>=12&&w.x+w.width<=268&&w.y+w.height<n.y&&n.x>=12&&n.x+n.width<=268&&n.y+n.height<=347});
          }
        }finally{
          path.textContent=original.name;number.textContent=original.number;
          if(original.length===null)name.removeAttribute('textLength');else name.setAttribute('textLength',original.length);
        }
      }
      return output;
    }""")
    assert len(samples)==10 and all(x['ok'] for x in samples),samples
    assert check_geometry(tailored,False)==actual
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'),'horizontal page clipping'
    assert not errors,errors
    print(f'{w}x{h}: stock Bristol home/away, different third, loaded kit fonts, genuine roster surname and 20-letter/00–99 SVG geometry passed',flush=True)
    page.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    for w,h,touch in [(1280,720,False),(1920,1080,False),(844,390,True),(390,844,True)]:
        exercise(browser,w,h,touch)
    browser.close()
