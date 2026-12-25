"""Check the pregame report against the club's played fixtures and both normal entry points."""
import os
import re

from playwright.sync_api import expect, sync_playwright


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    button('New GM Career').click(); button('Confirm manager profile').click()
    club = 'Bristol Breakers'
    button('View club offer: ' + club).click()
    button('Accept job').click()
    scout = page.get_by_text('Scout this matchup', exact=True)
    scout.focus()
    scout.press('Enter')
    report = page.get_by_role('region', name='Matchup report')
    expect(report).to_contain_text('First meeting this regular season')
    expect(report.get_by_text('Points per game', exact=True)).to_have_count(0)
    button('Adjust game tactics').click()
    expect(page.get_by_role('heading', name=club + ' game plan')).to_be_visible()
    button('Dashboard').click()
    button('Full schedule').click()
    button('Plan fixture workload').click()
    expect(page.get_by_label('Workload fixture', exact=True)).to_be_visible()
    button('Dashboard').click()
    sim = button('Quick Sim My Next Game')
    rounds = []
    for _ in range(20):
        if not scout.locator('..').evaluate('el => el.open'):
            scout.click()
        context = report.locator('.briefing-context strong')
        rounds.append(context.inner_text())
        if 'First meeting' not in report.locator('.briefing-series').inner_text():
            break
        sim.click()
        expect(context).not_to_have_text(rounds[-1])
    else:
        raise AssertionError('No return fixture found')
    expect(report.locator('.club-rival')).to_contain_text('under your management')
    dashboard_report = report.inner_text()
    button('Full schedule').click()
    expect(report).to_have_text(dashboard_report, use_inner_text=True)
    games = page.locator('.fixture-row:has(.fixture-score.final)').evaluate_all("""rows => rows.map(row => ({
        home: row.querySelector('.fixture-team span:last-child').textContent,
        away: row.querySelector('.fixture-team.right span:last-child').textContent,
        scores: [...row.querySelectorAll('.fixture-score strong')].map(el => Number(el.textContent))
    }))""")
    table = report.get_by_role('table')
    sides = table.locator('thead th').all_inner_texts()
    home = club.split(' ')[0].upper() in sides[0].upper()
    side = 0 if home else 1
    scored, conceded = [], []
    for game in games:
        if club not in (game['home'], game['away']):
            continue
        points, against = game['scores'][::1 if game['home'] == club else -1]
        scored.append(points)
        conceded.append(against)
    assert len(scored) >= 5
    wins = sum(a > b for a, b in zip(scored, conceded))
    for metric, value in [('Record', f'{wins}–{len(scored) - wins}'),
                          ('Points per game', f'{sum(scored)/len(scored):.1f}'),
                          ('Allowed per game', f'{sum(conceded)/len(scored):.1f}')]:
        expect(table.get_by_role('row').filter(has=page.get_by_role("rowheader", name=metric, exact=True)).locator('td').nth(side)).to_have_text(value)
    form = table.locator('.briefing-form').nth(side)
    expect(form.locator('li > [aria-hidden=true]')).to_have_text(
        ['W' if a > b else 'L' for a, b in zip(scored[-5:], conceded[-5:])])
    next_row = page.get_by_role('region', name=re.compile('^Next fixture · Round'))
    pair = next_row.locator('.fixture-team > span:last-child').all_text_contents()
    last = next(g for g in reversed(games) if {g['home'], g['away']} == set(pair))
    expect(report.locator('.briefing-series')).to_contain_text(
        f"{last['home']} {last['scores'][0]}–{last['scores'][1]} {last['away']}")
    if screenshot := os.getenv('BRIEFING_SCREENSHOT'):
        page.evaluate('document.fonts.ready')
        page.locator('.schedule-fixture-preview').screenshot(path=screenshot)
    button('Jump to next fixture').click()
    expect(next_row).to_be_focused()
    for width in [390, 320]:
        page.set_viewport_size({'width': width, 'height': 800})
        assert report.evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    page.set_viewport_size({'width': 1280, 'height': 800})
    button('Settings').click()
    dialog = page.get_by_role('dialog')
    dialog.get_by_role('button', name='League', exact=True).click()
    dialog.get_by_role('combobox', name='Text size', exact=True).select_option('200')
    dialog.get_by_role('button', name='Done').click()
    next_pair = next_row.locator('.fixture-team > span:last-child').all_text_contents()
    expect(button('Plan fixture workload')).to_have_count(int(club in next_pair))
    page.set_viewport_size({'width': 320, 'height': 800})
    assert report.evaluate('el => el.scrollWidth <= el.clientWidth + 1')
    assert not errors, errors
    browser.close()
    print('Prematch report agreed with actual scores, last meeting, five-game form and both entry points.')
