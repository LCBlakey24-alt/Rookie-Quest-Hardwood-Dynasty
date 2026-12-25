"""Browser regression: scouting and wage comparisons, a real hire, and save/reload."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
    page = browser.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:8831/'))
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    button('Staff').click()
    expect(page.locator('.staff-card [data-staff-portrait]').first).to_be_in_viewport()
    page.get_by_role('link', name='Workload planner').click()
    expect(page.locator('#staff-workload')).to_be_in_viewport()
    outfits = page.locator('details.staff-outfit-collection')
    outfits.locator('summary').click()
    expect(outfits.get_by_role('img')).to_have_count(4)
    assert page.evaluate('''async () => {
      const images = [...document.querySelectorAll('.staff-outfit-grid image[filter]')];
      return (await Promise.all(images.map(async el => {
        const image = new Image(); image.src = el.getAttribute('href'); await image.decode();
        return image.naturalWidth === 480 && image.naturalHeight === 600;
      }))).every(Boolean);
    }''')
    button('Staff Recruitment').click()

    market = page.get_by_role('table', name='Available staff candidates')
    rows = market.locator('tbody tr')
    expect(rows).to_have_count(46)
    expect(rows.locator('[data-staff-club]')).to_have_count(0)
    wages = [int(row.locator('td').nth(1).inner_text().replace('£', '').replace(',', '')) for row in rows.all()]
    assert wages == sorted(wages)
    scouts = page.get_by_label('Sort by', exact=True)
    scouts.select_option('scouting')
    ratings = [int(row.locator('td').nth(2).inner_text()) for row in rows.all()]
    assert ratings == sorted(ratings, reverse=True)
    page.get_by_label('Department', exact=True).select_option('Scouting')
    page.get_by_label('Filter by skill').select_option('scouting')
    page.get_by_label('Minimum rating').fill('80')
    assert rows.count() > 2
    filtered = rows.all()
    assert all('· Scouting' in row.inner_text() and int(row.locator('td').nth(2).inner_text()) >= 80 for row in filtered)

    page.get_by_label('Can hire now').check()
    candidate = rows.first.locator('td').first.locator('strong').inner_text()
    button(f'Hire {candidate}').click()
    expect(page.get_by_role('status').filter(has_text=f'{candidate} joined')).to_be_visible()
    expect(rows.filter(has_text=candidate)).to_have_count(0)
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    button('Staff').click()
    expect(button(f'Release {candidate}')).to_be_visible()
    hired = page.locator('.staff-card').filter(has=button(f'Release {candidate}'))
    expect(hired.locator('[data-staff-outfit="vest"]')).to_have_attribute('data-staff-club','bristol-breakers')
    button('Staff Recruitment').click()
    expect(rows).to_have_count(45)
    expect(rows.filter(has_text=candidate)).to_have_count(0)
    assert not errors, errors
    print(f'Compared 46 applicants by wage and scouting, filtered 80+ Scouts, hired and reloaded {candidate}.')
