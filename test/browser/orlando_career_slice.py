"""Play a new Orlando career through college, the pro Finals, the draft and a Season 2 result."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def resume(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=180000)
    expect(page.locator('.save-status[role=alert]')).to_have_count(0)
    page.reload()
    button(page, 'Continue').click()
    expect(page.get_by_role('heading', name='Orlando Comets', exact=True)).to_be_visible()


def finish_seasons(page):
    button(page, 'College Basketball').click()
    button(page, 'Simulate full college season').click()
    champion_label = page.get_by_text('National champion:', exact=False)
    expect(champion_label).to_be_visible(timeout=300000)
    champion = champion_label.inner_text().removeprefix('National champion: ').strip()
    assert champion
    resume(page)
    button(page, 'College Basketball').click()
    expect(champion_label).to_have_text('National champion: ' + champion)

    button(page, 'Dashboard').click()
    page.get_by_text('Simulation shortcuts', exact=True).click()
    page.get_by_label('Select simulation target').select_option('Season End')
    button(page, 'Simulate To Key Event').click()
    expect(page.get_by_role('heading', name='Offseason', exact=True)).to_be_visible(timeout=600000)
    resume(page)
    return champion


def complete_draft(page):
    button(page, 'Draft Room').click()
    button(page, 'Run lottery and open draft').click()
    expect(page.get_by_role('table', name='Draft class')).to_be_visible()
    available = page.get_by_label('Available draft player')
    # Nobody in the class shares a name, with each other or with a player already at the club.
    board = [option.split(' · ')[0].strip() for option in available.locator('option').all_inner_texts()[1:]]
    assert len(board) > 150, len(board)
    assert len(set(board)) == len(board), sorted({name for name in board if board.count(name) > 1})
    available.select_option(index=1)
    player_id = available.input_value()
    player_name = available.locator('option:checked').inner_text().split(' · ')[0]
    selected_portrait = page.locator('.draft-selected-player svg.player-portrait')
    expect(selected_portrait).to_be_visible()
    face = [selected_portrait.get_attribute(key) for key in ('data-face-recipe', 'data-face-detail')]
    assert all(face)
    button(page, 'Draft selected player').click()
    resume(page)
    button(page, 'Contracts').click()
    plan = page.get_by_role('article', name='Next season payroll')
    expect(plan).to_contain_text('New picks enter the forecast when the draft closes.')
    button(page, 'Draft Room').click()
    assert player_id not in available.locator('option').evaluate_all('(items) => items.map(item => item.value)')
    chosen = page.get_by_role('listitem').filter(has_text=f'Orlando Comets · Your pick: {player_name},')
    expect(chosen).to_have_count(1)
    page.once('dialog', lambda dialog: dialog.accept())
    button(page, 'Auto-pick remaining selections').click()
    expect(page.get_by_text('60 of 60 selections made.', exact=False)).to_be_visible(timeout=60000)
    button(page, 'Contracts').click()
    expect(plan).to_contain_text('projected draft addition')
    forecast = plan.locator('dd').all_text_contents()[:2]
    if os.getenv('SCREENSHOT_DIR'):
        plan.screenshot(path=Path(os.environ['SCREENSHOT_DIR']) / 'draft-planner.png')
    if os.getenv('OFFSEASON_EXPORT'):
        button(page, 'Main menu').click()
        button(page, 'Load Game').click()
        with page.expect_download(timeout=90000) as download:
            button(page, 'Export Orlando draft QA').click()
        download.value.save_as(os.environ['OFFSEASON_EXPORT'])
        resume(page)
    button(page, 'Summary').click()
    page.once('dialog', lambda dialog: dialog.accept())
    button(page, 'Start Season 2').click()
    expect(page.get_by_role('region', name='Club calendar')).to_contain_text('Season 2', timeout=30000)
    resume(page)
    button(page, 'Contracts').click()
    expect(page.locator('.contract-row')).to_have_count(int(forecast[0].split()[0]))
    return player_id, player_name, face, forecast[1]


def verify_opening_game(page, champion, player_name, face):
    button(page, 'Draft Room').click()
    expect(page.get_by_role('heading', name='Last completed draft · Season 1')).to_be_visible()
    page.get_by_text('View completed selections', exact=True).click()
    archive = page.locator('details').filter(has=page.get_by_text('View completed selections', exact=True))
    expect(archive.get_by_role('listitem')).to_have_count(60)
    expect(archive).to_contain_text(f'Orlando Comets: {player_name} ·')
    button(page, 'College Basketball').click()
    expect(page.get_by_text(f'Season 1 winner: {champion}.', exact=True)).to_be_visible()
    button(page, 'Roster').click()
    rookie = button(page, player_name).locator('svg.player-portrait')
    expect(rookie).to_be_visible()
    assert [rookie.get_attribute(key) for key in ('data-face-recipe', 'data-face-detail')] == face
    button(page, 'Dashboard').click()
    button(page, 'Quick Sim My Next Game').click()
    button(page, 'Results').click()
    score = page.get_by_role('region', name='Final score', exact=True)
    expect(score).to_contain_text('Orlando Comets', ignore_case=True)
    opening_result = score.inner_text()
    resume(page)
    button(page, 'Results').click()
    assert score.inner_text() == opening_result, 'The Season 2 opener changed on reload.'


def verify_export(page, player_id, payroll):
    button(page, 'Main menu').click()
    button(page, 'Load Game').click()
    with page.expect_download(timeout=90000) as download:
        button(page, 'Export Orlando draft QA').click()
    save = json.loads(Path(download.value.path()).read_bytes())
    assert save['currentSeason'] == 2
    actual = sum(player['contract']['annualWage'] for player in save['selectedTeamState']['roster'])
    # Orlando displays USD at the game's 1.25 rate. Saves keep base wages.
    assert payroll == f'${actual * 1.25:,.0f}', (payroll, actual)
    club_id = save['selectedTeamId']
    history = save['careerHistory']
    selections = history['nablDraftArchive'][0]['selections']
    assert len(selections) == len({pick['playerId'] for pick in selections}) == 60
    assert [pick['number'] for pick in selections] == list(range(1, 61))
    assert any(pick['playerId'] == player_id and pick['teamId'] == club_id for pick in selections)
    assert player_id in {player['id'] for player in save['selectedTeamState']['roster']}
    assert len(history['resultArchive'][0]['regularSeasonResults']) == 1230
    assert history['lastCollegeBasketball']['season'] == 1
    managed_games = [game for game in save['results'] if club_id in (game['homeTeamId'], game['awayTeamId'])]
    assert len(managed_games) == 1 and managed_games[0]['homeScore'] != managed_games[0]['awayScore']


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    page.set_default_timeout(30000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173/'))
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    button(page, 'NABL · US & Canada').click()
    button(page, 'View club offer: Orlando Comets').click()
    page.get_by_label('Career name').fill('Orlando draft QA')
    button(page, 'Accept job').click()
    college_champion = finish_seasons(page)
    selected_id, selected_name, rookie_face, wages = complete_draft(page)
    verify_opening_game(page, college_champion, selected_name, rookie_face)
    verify_export(page, selected_id, wages)
    assert not errors, errors
    print(f'{college_champion} won the college championship. All 60 selections, Orlando rookie {selected_name} '
          'and the Season 2 opening result survived reload.', flush=True)
    browser.close()
