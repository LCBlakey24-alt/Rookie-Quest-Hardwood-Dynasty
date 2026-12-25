"""Use CHROMIUM_PATH and GAME_URL to exercise the feedback and fresh career flows."""
import os
from playwright.sync_api import expect, sync_playwright

url = os.environ.get('GAME_URL', 'http://127.0.0.1:8786')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    context = browser.new_context(viewport={'width': 1280, 'height': 720},
                                  permissions=['clipboard-read', 'clipboard-write'])
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(url)
    page.get_by_role('button', name='Playtest & feedback').click()
    expect(page.get_by_role('heading', name='Browser playtest')).to_be_focused()
    field = page.get_by_role('textbox', name='Feedback')
    original = field.input_value()
    assert 'Build:' in original and 'What did you expect' in original
    field.fill(original + 'Synthetic feedback, not a career export.')
    requests = []
    page.on('request', lambda request: requests.append(request.url))
    page.get_by_role('button', name='Copy feedback').click()
    expect(page.get_by_role('status')).to_have_text('Feedback copied. Nothing was sent.')
    assert page.evaluate('navigator.clipboard.readText()') == field.input_value()
    assert not requests, requests
    page.evaluate("""() => { navigator.clipboard.writeText = () => Promise.reject(new Error('Blocked')); }""")
    page.get_by_role('button', name='Copy feedback').click()
    expect(field).to_be_focused()
    assert field.evaluate('(element) => element.selectionStart === 0 && element.selectionEnd === element.value.length')
    page.reload()
    page.get_by_role('button', name='Playtest & feedback').click()
    expect(field).to_have_value(original)
    page.get_by_role('button', name='Back to main menu').click()
    expect(page.get_by_role('button', name='Playtest & feedback')).to_be_focused()
    page.get_by_role('button', name='New GM Career').click(); page.get_by_role('button', name='Confirm manager profile').click()
    page.get_by_role('button', name='View club offer: Bristol Breakers').click()
    page.get_by_label('Career name').fill('Browser pilot')
    page.get_by_role('button', name='Accept job', exact=True).click()
    expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible()
    page.get_by_role('button', name='Quick Sim My Next Game', exact=True).click()
    page.get_by_role('button', name='Main menu', exact=True).click()
    page.get_by_role('button', name='Load Game', exact=True).click()
    expect(page.get_by_role('button', name='Recover previous checkpoint for Browser pilot')).to_be_visible()
    page.reload()
    expect(page.get_by_text('Browser pilot', exact=True)).to_be_visible()
    page.get_by_role('button', name='Continue', exact=True).click()
    expect(page.get_by_role('heading', name='Bristol Breakers', exact=True)).to_be_visible()
    assert not errors, errors
    print('Anonymous desktop test: feedback copy/fallback, no submissions, no persistence; Bristol career, game and reload verified.')
