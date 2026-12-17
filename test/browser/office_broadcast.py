"""A fictional career from an empty Club TV to one saved, attributed post-match interview."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1600, 'height': 1000}, reduced_motion='reduce')
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:4173'))

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    for name in ('New GM Career', 'View club offer: Bristol Breakers', 'Accept job', 'GM Office'):
        button(name).click()
    room = page.locator('.gm-office')
    expect(room.locator('.office-pin')).to_have_count(8)
    expect(room).to_contain_text('£')
    assert room.locator('img').first.evaluate('async img => { await img.decode(); return img.naturalWidth > 0 }')
    button('Club TV').click()
    tv = page.get_by_role('dialog', name='Club TV')
    expect(tv).to_contain_text('Your first result')
    page.keyboard.press('Escape')
    expect(button('Club TV')).to_be_focused()
    button('Trophies').click()
    expect(page.get_by_role('dialog', name='Trophy cabinet')).to_contain_text('Before this career')
    button('Close').click()
    button('Phone').click()
    button('Close phone').click()
    expect(button('Phone')).to_be_focused()
    for width in (360, 740, 1280, 1600):
        page.set_viewport_size({'width': width, 'height': 960})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        for pin in room.locator('.office-pin').all():
            pin.click(trial=True)
    button('Match preview').click()
    button('Coach Live').click()
    expect(page.locator('.opening-five .player-portrait')).to_have_count(10)
    expect(page.locator('.opening-five li').first).to_have_css('animation-name', 'none')
    button('Crowd sound').click()
    expect(button('Crowd sound')).to_have_attribute('aria-pressed', 'true')
    button('Play Next Minute').click()
    expect(page.locator('.opening-five')).to_have_count(0)
    expect(page.locator('.lead-track li')).to_have_count(1)
    button('Crowd sound').click()
    expect(button('Crowd sound')).to_have_attribute('aria-pressed', 'false')
    # Step the rest of this game, allowing for extra periods.
    for _ in range(80):
        if button('View Results').count():
            break
        if button('Advance to next period').count():
            button('Advance to next period').click()
        else:
            button('Play Next Minute').click()
    button('View Results').click()
    expect(page.locator('.game-star')).to_be_visible()
    expect(page.locator('.lead-track ol li').first).to_contain_text('Q1')
    expect(page.locator('.result-scorecard .gm-game-shot-chart')).to_have_count(2)
    page.locator('details:has(.gm-game-shot-chart) > summary').first.click()
    button('Shot heatmap').click()
    expect(page.locator('.gm-court-diagram text').first).to_be_visible()
    button('Shot heatmap').click()
    expect(page.locator('.gm-shot-cluster').first).to_be_visible()
    press = page.locator('.broadcast-press')
    press.locator('summary').click()
    choice = press.get_by_role('button').first
    answer = choice.inner_text()
    choice.click()
    expect(press.locator('blockquote')).to_contain_text(answer)
    expect(press.get_by_role('button')).to_have_count(0)
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    button('GM Office').click()
    button('Club TV').click()
    expect(tv).to_contain_text(answer)
    button('Full match report').click()
    expect(press.locator('summary')).to_contain_text('On the record')
    assert not errors, errors
    browser.close()
    print('Office, phone focus, live lineup, game, shot map, quote and cold reload passed.')
