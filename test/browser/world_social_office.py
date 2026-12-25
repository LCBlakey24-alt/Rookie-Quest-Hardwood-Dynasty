"""Welcome communications, proactive contact, official game news and club confidence."""
import os,re
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
    p=b.new_page(viewport={'width':1366,'height':768},reduced_motion='reduce');p.set_default_timeout(60000);errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto(os.getenv('GAME_URL','http://127.0.0.1:4173'),wait_until='domcontentloaded')
    button=lambda name:p.get_by_role('button',name=name,exact=True)
    nav=lambda name:p.get_by_role('navigation',name='Main navigation').get_by_role('button',name=name,exact=True)
    button('New GM Career').click(); button('Confirm manager profile').click();button('View club offer: Bristol Breakers').click();button('Accept job').click()
    p.locator('.gm-phone-launch').click();phone=p.get_by_role('dialog',name='GM phone')
    phone.get_by_role('button',name=re.compile(r'^Email')).first.click()
    expect(phone.get_by_role('button',name=re.compile('Welcome to Bristol Breakers'))).to_be_visible()
    phone.get_by_role('button',name=re.compile('Welcome to Bristol Breakers')).click()
    expect(phone).to_contain_text('Our target is');expect(phone).to_contain_text('annual player wage ceiling')
    phone.get_by_role('button',name='Contacts',exact=True).click()
    contacts=phone.locator('.gm-contact-list button');# use a visible player contact, not the staff welcome thread
    if contacts.count()==0: contacts=phone.get_by_role('list').last.get_by_role('button')
    person=contacts.first;person.click();phone.get_by_role('button',name='View conversation',exact=True).click()
    phone.get_by_role('button',name='Offer encouragement',exact=True).click()
    expect(phone).to_contain_text('I appreciate your work');expect(phone).to_contain_text('Awaiting reply')
    expect(phone.get_by_role('button',name='Offer encouragement',exact=True)).to_be_disabled()
    phone.get_by_role('button',name='Close phone',exact=True).click()
    nav('GM Office').click();expect(p.get_by_role('region',name='Club confidence').locator('meter')).to_have_count(3)
    nav('Dashboard').click();button('Quick Sim My Next Game').click()
    p.locator('.gm-phone-launch').click();phone.get_by_role('button',name=re.compile(r'^News')).first.click();phone.get_by_role('button',name='World news',exact=True).click()
    expect(phone.get_by_text('Official club social post',exact=False).first).to_be_visible(timeout=60000)
    expect(phone.get_by_role('article').filter(has_text='Bristol Breakers · Official').first).to_contain_text('Final score')
    phone.get_by_role('button',name='Close phone',exact=True).click();expect(p.get_by_text('Saving career…',exact=True)).to_have_count(0,timeout=60000)
    p.reload(wait_until='domcontentloaded');button('Continue').click();nav('GM Office').click();expect(p.get_by_role('region',name='Club confidence').locator('meter')).to_have_count(3)
    assert not errors,errors
    print('Board welcome, proactive text, reply timing, confidence meters, official news and saved career passed.',flush=True);b.close()
