"""Local synthetic hosting, single-code joining and public directory UI."""
import os
from playwright.sync_api import expect,sync_playwright
URL=os.getenv('HC_PRIVATE_BROWSER_URL','http://127.0.0.1:4197')
FITS="""() => {const r=document.scrollingElement;if(r.scrollHeight>innerHeight+1||r.scrollWidth>innerWidth+1)return {actual:[r.scrollWidth,r.scrollHeight],viewport:[innerWidth,innerHeight]};return [...document.querySelectorAll('.private-league-panel :is(button,input,select):not(:disabled)')].flatMap(e=>{const p=e.getBoundingClientRect(),hit=document.elementFromPoint(p.x+p.width/2,p.y+p.height/2);return p.top<0||p.bottom>innerHeight+1||p.right>innerWidth+1||p.left<0||p.height<43||!(hit===e||e.contains(hit))?[e.textContent.trim()||e.getAttribute('type')]:[]})}"""
def run(browser,w,h):
    a,b=[browser.new_context(viewport={'width':w,'height':h},reduced_motion='reduce') for _ in range(2)]
    host,friend=a.new_page(),b.new_page()
    host.request.post(URL+'/__qa/reset')
    for page,seat in [(host,'host'),(friend,'friend')]:
        page.goto(URL+'/test/private-beta/browser/harness.html?hosting=1&seat='+seat,wait_until='domcontentloaded')
        expect(page.get_by_role('button',name='Host multiplayer league')).to_be_visible()
    def btn(p,name):return p.get_by_role('button',name=name,exact=True)
    def fit(p,label):
        result=p.evaluate(FITS)
        assert result==[],(w,h,label,result)
    fit(host,'access')
    btn(host,'Host multiplayer league').click()
    host.get_by_label('Country / connected league system').select_option('iberia')
    host.get_by_label('Maximum managers').select_option('2')
    fit(host,'host settings')
    btn(host,'Create league lobby').click()
    expect(host.get_by_role('region',name='Shared league lobby')).to_be_visible()
    league_select=host.get_by_role('combobox',name='League',exact=True)
    expect(league_select).to_be_visible()
    expect(league_select.locator('option')).to_have_count(3)
    league_options=league_select.locator('option').evaluate_all('xs=>xs.map(x=>x.value).filter(Boolean)')
    assert set(league_options)=={'IBL','IB2'},league_options
    btn(host,'Invites').click();btn(host,'Create one-hour invite').click()
    invitation=host.get_by_label('One-time code, share privately').input_value()
    assert invitation.startswith('HC1.')
    friend.get_by_label('Invitation code').fill(invitation)
    btn(friend,'Join invited league').click()
    expect(friend.get_by_role('region',name='Shared league lobby')).to_be_visible()
    btn(friend,'Campaigns').click();btn(friend,'Browse community leagues').click();btn(friend,'Find open leagues').click()
    expect(friend.get_by_text('No open community leagues in this system.')).to_be_visible()
    fit(friend,'empty community')
    btn(host,'Campaigns').click();btn(host,'Host multiplayer league').click()
    host.get_by_label('League privacy').select_option('public')
    host.get_by_label('Maximum managers').select_option('2')
    btn(host,'Create league lobby').click();expect(host.get_by_role('region',name='Shared league lobby')).to_be_visible()
    btn(friend,'Find open leagues').click()
    expect(btn(friend,'Join league')).to_be_visible()
    fit(friend,'community results')
    btn(friend,'Join league').click();expect(friend.get_by_role('region',name='Shared league lobby')).to_be_visible()
    btn(friend,'Campaigns').click();btn(friend,'Browse community leagues').click();btn(friend,'Find open leagues').click()
    expect(friend.get_by_text('No open community leagues in this system.')).to_be_visible()
    a.close();b.close();print(f'{w}x{h}: real engine host, private single code and public listing/join UI passed',flush=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--no-zygote'])
    for width,height in [(1280,720),(1920,1080),(844,390)]:run(browser,width,height)
    browser.close()
