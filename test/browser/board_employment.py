"""Use a synthetic completed season from board-employment.test.mjs, not a real player's state."""
import os
import re
from playwright.sync_api import expect, sync_playwright

url = os.environ.get('GAME_URL', 'http://127.0.0.1:8831/')
fixture = os.environ.get('HARDWOOD_BOARD_FIXTURE', '/tmp/hw-board-final-career.json')
CHECKPOINT = """([after, name]) => new Promise(resolve => {
 const request = indexedDB.open('hardwood-dynasty-careers');
 request.onerror = () => resolve(0);
 request.onsuccess = () => {
  const db = request.result;
  const tx = db.transaction('careers');
  const rows = tx.objectStore('careers').getAll();
  rows.onsuccess = () => {
   const revision = rows.result.find(career => career.name === name)?.revision ?? 0;
   resolve(revision > after ? revision : 0);
  };
  tx.oncomplete = () => db.close();
  tx.onabort = () => { db.close(); resolve(0); };
 };
})"""

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = b.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('dialog', lambda dialog: dialog.accept())
    page.goto(url)
    page.get_by_role('button', name='Load Game', exact=True).click()
    page.get_by_label('Import a save file').set_input_files(fixture)
    page.get_by_label('Career name').fill('Employment QA')
    page.get_by_role('button', name='Import and continue').click()
    page.get_by_role('button', name='Board & Finance', exact=True).click()
    expect(page.get_by_role('list', name='Board correspondence')).to_contain_text('behind its')
    page.get_by_role('button', name='Summary', exact=True).click()
    expect(page.get_by_text('Dismissed ·', exact=False)).to_be_visible()
    page.get_by_role('button', name='Archive season & open job centre', exact=True).click()
    expect(page.get_by_role('heading', name='GM job centre')).to_be_visible()
    expect(page.get_by_text('Your career history remains in this save.', exact=False)).to_be_visible()
    vacancy = page.locator('article').filter(has_text='This role requires stronger recent results').first
    vacancy.get_by_role('button', name=re.compile('^Apply to')).click()
    expect(vacancy.get_by_role('status')).to_contain_text('Declined')
    rebuild = page.locator('article').filter(has_text='prepared to offer a route back').first
    club = rebuild.get_by_role('heading').inner_text()
    rebuild.get_by_role('button', name=f'Apply to {club}').click()
    expect(rebuild.get_by_role('status')).to_contain_text('Offered')
    page.wait_for_function("!document.body.innerText.includes('Saving career…')")
    page.reload()
    page.get_by_role('button', name='Continue', exact=True).click()
    expect(page.get_by_role('heading', name='GM job centre')).to_be_visible()
    expect(page.get_by_text('Declined.', exact=True)).to_be_visible()
    page.get_by_role('button', name=f'Accept {club} job').click()
    expect(page.get_by_role('heading', name=club, exact=True)).to_be_visible()
    page.get_by_role('button', name='Quick Sim My Next Game', exact=True).click()
    page.get_by_role('button', name='Board & Finance', exact=True).click()
    page.get_by_text('Past board reviews', exact=True).click()
    expect(page.get_by_text('Season 1 · Bristol Breakers · Dismissed', exact=False)).to_be_visible()
    page.wait_for_function("!document.body.innerText.includes('Saving career…')")
    page.reload()
    page.get_by_role('button', name='Continue', exact=True).click()
    expect(page.get_by_role('heading', name=club, exact=True)).to_be_visible()
    page.get_by_role('button', name='Summary', exact=True).click()
    old_season = page.locator('details').filter(has=page.locator('summary').filter(has_text='Season 1 · Bristol Breakers · BSBL'))
    expect(old_season.locator(':scope > summary')).to_contain_text('0–22')
    old_season.locator(':scope > summary').click()
    old_season.get_by_text('Squad performance', exact=True).click()
    expect(old_season.get_by_label('Archived league performance')).to_contain_text('Kai Mercer')
    assert not errors, errors
    print(f'Warning, dismissal, rejection, offer after reload, {club} Season 2 match and Bristol archive all verified.')

    if repeat_fixture := os.environ.get('HARDWOOD_REHIRE_FIXTURE'):
        page = b.new_page(viewport={'width': 1280, 'height': 720})
        page.goto(url)
        page.get_by_role('button', name='Load Game', exact=True).click()
        page.get_by_label('Import a save file').set_input_files(repeat_fixture)
        page.get_by_label('Career name').fill('Repeat dismissal QA')
        page.get_by_role('button', name='Import and continue').click()
        expect(page.get_by_role('heading', name='GM job centre')).to_be_visible()
        version = page.wait_for_function(CHECKPOINT, arg=[0, 'Repeat dismissal QA']).json_value()
        page.get_by_role('button', name='Apply to Nottingham Outlaws', exact=True).click()
        expect(page.get_by_role('button', name='Accept Nottingham Outlaws job', exact=True)).to_be_visible()
        version = page.wait_for_function(CHECKPOINT, arg=[version, 'Repeat dismissal QA']).json_value()
        page.reload()
        page.get_by_role('button', name='Continue', exact=True).click()
        page.get_by_role('button', name='Accept Nottingham Outlaws job', exact=True).click()
        expect(page.get_by_role('heading', name='Nottingham Outlaws', exact=True)).to_be_visible()
        version = page.wait_for_function(CHECKPOINT, arg=[version, 'Repeat dismissal QA']).json_value()
        page.get_by_role('button', name='Quick Sim My Next Game', exact=True).click()
        version = page.wait_for_function(CHECKPOINT, arg=[version, 'Repeat dismissal QA']).json_value()
        page.reload()
        page.get_by_role('button', name='Continue', exact=True).click()
        expect(page.get_by_role('heading', name='Nottingham Outlaws', exact=True)).to_be_visible()
        print('Season 4: applied again to former club, retained new offer after reload, signed and played the next game.')
