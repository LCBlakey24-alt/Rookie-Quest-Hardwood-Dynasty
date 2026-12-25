"""Scroll the rookie creator and navigate search fields using a laptop keyboard."""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1366, 'height': 768}, reduced_motion='reduce')
    page.set_default_timeout(60000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    if os.getenv('SOLO_CAREER_QA') != '1':
        page.add_init_script("if (!localStorage.getItem('hardwood-solo-v1:locked-save')) localStorage.setItem('hardwood-solo-v1:locked-save', 'original player-career data');")
    page.goto(URL, wait_until='domcontentloaded')
    button = lambda name: page.get_by_role('button', name=name, exact=True)
    if os.getenv('SOLO_CAREER_QA') == '1':
        button('Solo Player Career').click()
        expect(page.locator('.solo-screen')).to_be_visible()
        page.mouse.move(700, 600)
        page.mouse.wheel(0, 650)
        page.wait_for_function('window.scrollY > 0')
        page.get_by_role('textbox', name='Player name').fill('Test Rookie')
        button('Back to main menu').click()
    else:
        locked = button('Player Career Mode — Coming Soon')
        expect(locked).to_be_disabled()
        expect(locked).to_contain_text('Coming Soon')
        # Synthetic click cannot bypass the disabled button and navigation guard.
        locked.evaluate("el => el.dispatchEvent(new MouseEvent('click', {bubbles:true}))")
        expect(page.locator('.solo-screen')).to_have_count(0)
        assert page.evaluate("localStorage.getItem('hardwood-solo-v1:locked-save')") == 'original player-career data'
    button('New GM Career').click(); button('Confirm manager profile').click()
    search = page.get_by_role('searchbox', name='Search all clubs')
    search.fill('orlando')
    search.press('ArrowDown')
    expect(button('View club offer: Orlando Comets')).to_be_focused()
    search.fill('no-such-test-club')
    search.press('ArrowDown')
    expect(page.locator('.shortlist-switch')).to_be_focused()
    search.fill('')
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    nav = page.get_by_role('navigation', name='Main navigation')
    expect(nav).to_be_visible()
    expect(nav.get_by_role('button', name='Dashboard', exact=True)).to_have_attribute('aria-current','page')
    expect(nav.get_by_role('button', name='Front office', exact=True)).to_have_attribute('aria-expanded','true')
    for label, field in [('Inbox', 'Search inbox messages'), ('Free Agents', 'Search free agents'), ('Staff', 'Search staff'), ('Transfer market', 'Search players and clubs')]:
        target = nav.get_by_role('button', name=label, exact=True)
        group = nav.get_by_role('button', name={'Inbox':'Front office','Free Agents':'Recruitment','Staff':'Club','Transfer market':'Recruitment'}[label], exact=True)
        expect(group).to_be_visible()
        if group.get_attribute('aria-expanded') == 'false':
            group.click()
        expect(group).to_have_attribute('aria-expanded','true')
        expect(target).to_be_visible()
        target.click()
        expect(target).to_have_attribute('aria-current','page')
        if label == 'Staff':
            button('Staff Recruitment').click()
        elif label == 'Transfer market':
            button('Recruit players').click()
        field_input = page.get_by_role('searchbox', name=field)
        field_input.fill('Test')
        field_input.evaluate('el => el.setSelectionRange(2, 2)')
        field_input.press('ArrowLeft')
        expect(field_input).to_be_focused()
        assert field_input.evaluate('el => el.selectionStart') == 1
        field_input.press('ArrowDown')
        expect(field_input).not_to_be_focused()
        assert field_input.evaluate('''el => {
          const target = document.activeElement;
          const panel = el.closest('.panel, .transfer-search');
          if (!panel || !target || !panel.contains(target) || target === el ||
              !target.matches('a[href], button, input, select, textarea, summary, [tabindex]') || target.matches(':disabled')) return false;
          const rect = target.getBoundingClientRect();
          const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
          const hit = document.elementFromPoint(x, y);
          return rect.width > 0 && rect.height > 0 && x >= 0 && x < innerWidth && y >= 0 && y < innerHeight &&
            Boolean(hit && (hit === target || target.contains(hit)));
        }'''), f'{label}: search exit should focus an uncovered control in its panel'
        expect(field_input).to_have_value('Test')
    assert not errors, errors
    browser.close()
    print(('Solo QA scroll' if os.getenv('SOLO_CAREER_QA') == '1' else 'Public Solo Coming Soon lock') + ', club results, empty results and four GM searches passed.', flush=True)
