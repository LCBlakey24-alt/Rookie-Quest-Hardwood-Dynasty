"""GM roster comparison, tactical changes and club league averages in a disposable career."""
import os

from playwright.sync_api import expect, sync_playwright

from gm_controller_reach import AUDIT, PAD, URL


def audit_roster(browser, layout):
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce')
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.add_init_script(PAD)
    page.add_init_script(f"localStorage.setItem('hoop-dynasty-display-density', '{layout}')")
    page.goto(URL)

    def button(name):
        return page.get_by_role('button', name=name, exact=True)

    def check_pad(selector):
        result = page.evaluate(AUDIT, selector)
        assert result['count'] >= 4 and not result['unreachable'], (selector, layout, result)

    button('New GM Career').click(); button('Confirm manager profile').click()
    button('View club offer: Bristol Breakers').click()
    button('Accept job').click()
    menu = page.get_by_role('navigation', name='Main navigation')
    roster = menu.get_by_role('button', name='Roster', exact=True)
    roster.click()
    check_pad('.content-area')
    filters = page.get_by_role('group', name='Filter roster')
    position = page.get_by_label('Filter by position')
    position.select_option('PG')
    players = page.locator('[data-profile-player]')
    expect(players).to_have_count(2)
    filters.get_by_role('button', name='Starters').click()
    expect(players).to_have_count(1)
    expect(button('Kai Mercer')).to_be_visible()
    trigger = button('Compare players')
    trigger.click()
    dialog = page.get_by_role('dialog', name='Compare players')
    expect(dialog).to_be_visible()
    check_pad('dialog.roster-compare')
    first, second = dialog.get_by_label('First player'), dialog.get_by_label('Second player')
    expect(first.locator('option:checked')).to_contain_text('Kai Mercer')
    expect(second.locator('option:checked')).to_contain_text('Archie Voss')
    expect(first.locator('option:disabled')).to_contain_text('Archie Voss')
    expect(dialog.locator('dd')).to_have_text(['0', '—', '—', '—', '—'] * 2)
    first.focus()
    page.evaluate('window.padInput(0)')
    page.evaluate('window.padInput(13)')
    expect(first.locator('option:checked')).not_to_contain_text('Kai Mercer')
    page.evaluate('window.padInput(1)')
    expect(first.locator('option:checked')).to_contain_text('Kai Mercer')
    page.evaluate('window.padInput(1)')
    expect(dialog).not_to_be_visible()
    expect(trigger).to_be_focused()
    filters.get_by_role('button', name='Injured').click()
    button('Clear filters').click()
    expect(players).to_have_count(10)
    expect(position).to_have_value('')
    trigger.click()
    button('Open tactics').click()
    button('Bench · Archie Voss').click()
    page.get_by_role('button',name='Manual minutes',exact=True).click()
    expected = page.get_by_label('Archie Voss expected minutes').input_value()
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
    page.reload()
    button('Continue').click()
    roster.click()
    filters.get_by_role('button', name='Starters').click()
    expect(players).to_have_count(5)
    expect(button('Archie Voss')).to_be_visible()
    position.select_option('PG')
    trigger.click()
    second.select_option(label='Archie Voss · PG')
    expect(dialog.locator('.roster-availability').last).to_contain_text(f'Starter · {expected} min')
    page.keyboard.press('Escape')
    expect(trigger).to_be_focused()

    if layout == 'Compact':
        menu.get_by_role('button', name='Dashboard', exact=True).click()
        button('Quick Sim My Next Game').click()
        roster.click()
        button('Sort: MIN').click()
        minutes = [int(slot.split()[-2]) for slot in page.locator('.roster-slot').all_inner_texts()]
        assert minutes == sorted(minutes, reverse=True)
        button('Sort: PPG').click()
        row = page.locator('.roster-row:not(.roster-row-header)').first
        name = row.locator('[data-profile-player]').get_attribute('aria-label')
        averages = row.locator('[data-label="PTS / REB / AST"]').inner_text()
        trigger.click()
        expect(first.locator('option:checked')).to_contain_text(name)
        stats = dialog.locator('.roster-side').first.locator('dd').all_inner_texts()
        assert stats[0] == '1' and stats[2:] == averages.split(' / '), (stats, averages)
        for width, scale in [(360, 1), (360, 2), (1280, 2)]:
            page.set_viewport_size({'width': width, 'height': 800})
            page.evaluate("""scale => {
                document.documentElement.dataset.textSize = scale * 100;
                document.documentElement.style.setProperty('--hd-type-scale', scale);
            }""", scale)
            for panel in (page.locator('.roster-table'), dialog):
                assert panel.evaluate('el => el.scrollWidth <= el.clientWidth + 1'), (width, scale, panel)
        button('Close comparison').click()
        expect(trigger).to_be_focused()
    assert not errors, errors
    print(f'{layout} roster, rotation, comparison and controller checks passed', flush=True)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
        audit_roster(browser, 'Compact')
        audit_roster(browser, 'TV')
        browser.close()
