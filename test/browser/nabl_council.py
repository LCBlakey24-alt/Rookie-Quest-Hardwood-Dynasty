"""Run after setting HARDWOOD_COUNCIL_FIXTURE during test/nabl-draft.test.mjs."""
import os
import re
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:8831/'))
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    button('Load Game').click()
    page.get_by_label('Import a save file').set_input_files(os.environ['HARDWOOD_COUNCIL_FIXTURE'])
    page.get_by_label('Career name').fill('Council QA')
    button('Import and continue').click()
    button('Draft Room').click()
    rules = page.get_by_text('Lottery rules', exact=True)
    if rules.locator('..').get_attribute('open') is None:
        rules.click()
    expect(page.get_by_role('status', name='Active lottery weights')).to_contain_text('Standard lottery')
    button('Summary').click()
    council = page.get_by_role('article', name='Board of Governors meeting')
    expect(council.get_by_label('GM recommendation')).to_be_visible()
    council.get_by_label('GM recommendation').select_option('Support')
    button('Send advice and hold vote').click()
    status = council.get_by_role('status')
    expect(status).to_contain_text('Motion passed')
    vote = status.inner_text()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    button('Summary').click()
    assert status.inner_text() == vote
    expect(button('Send advice and hold vote')).to_have_count(0)

    page.get_by_role('button', name=re.compile('^Email')).first.click()
    button('News').click()
    button('World news').click()
    expect(page.get_by_role('article', name='Confirmed league decision')).to_contain_text('Season 4 will use equal lottery weights')
    button('Close phone').click()
    button('Draft Room').click()
    rules = page.get_by_text('Lottery rules', exact=True)
    if rules.locator('..').get_attribute('open') is None:
        rules.click()
    expect(page.get_by_role('status', name='Active lottery weights')).to_contain_text('Standard lottery')

    button('Summary').click()
    button('Start Season 4').click()
    button('Draft Room').click()
    rules = page.get_by_text('Lottery rules', exact=True)
    if rules.locator('..').get_attribute('open') is None:
        rules.click()
    expect(page.get_by_role('status', name='Active lottery weights')).to_contain_text('Equal-weight trial')
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    button('Draft Room').click()
    rules = page.get_by_text('Lottery rules', exact=True)
    if rules.locator('..').get_attribute('open') is None:
        rules.click()
    expect(page.get_by_role('status', name='Active lottery weights')).to_contain_text('Equal-weight trial')
    assert not errors, errors
    print(vote)
    print('Recorded vote and unchanged current draft survived reload; the trial activated only in the following season.')
