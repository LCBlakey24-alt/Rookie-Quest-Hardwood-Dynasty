"""Accept a return job and check the old and the new club do not share the same hires."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:8831/'))
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    button('Load Game').click()
    page.get_by_label('Import a save file').set_input_files(os.environ['HARDWOOD_STAFF_RETURN_FIXTURE'])
    page.get_by_label('Career name').fill('Staff return QA')
    button('Import and continue').click()
    button('Apply to Nottingham Outlaws').click()
    button('Accept Nottingham Outlaws job').click()
    button('Staff').click()
    expect(button('Release Farah Ali')).to_be_visible()
    expect(button('Release Lucia Costa')).to_have_count(0)
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    button('Staff').click()
    expect(button('Release Farah Ali')).to_be_visible()
    button('Staff Recruitment').click()
    search = page.get_by_role('searchbox', name='Search staff')
    search.fill('Lucia Costa')
    expect(page.get_by_text('No available staff match these filters.')).to_be_visible()
    assert not errors, errors
    print('Returned Nottingham hire Farah Ali restored after reload; Leeds hire Lucia Costa could not be rehired simultaneously.')
