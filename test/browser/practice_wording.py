"""Practice is named as each league's calendar names it: weekdays in Britain, numbered prep slots everywhere else.
Plays a practice, a game and a cold reload in France, North America, Australia and Britain through the real UI."""
import os
import re
from playwright.sync_api import expect, sync_playwright

URL = os.environ.get('GAME_URL', 'http://127.0.0.1:8790')
WEEKLY = re.compile(r'(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|this week|weekly|\bweek \d+)', re.I)
VIEWS = ('Dashboard', 'Training', 'Staff', 'Results')


class Text(str):
    """Page text compared without case: the stylesheet upper-cases some headings."""
    def __contains__(self, phrase):
        return phrase.lower() in self.lower()


def button(scope, label):
    return scope.get_by_role('button', name=label, exact=True)


def saved(page):
    expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)


def tour(page):
    """The text of each page that talks about practice, with the opening guide unfolded."""
    pages = {}
    for view in VIEWS:
        button(page, view).click()
        if view == 'Dashboard':
            guide = page.locator('details.gm-first-week-guide')
            if guide.count() and guide.get_attribute('open') is None:
                guide.locator('summary').click()
        expect(page.locator('.gm-career-view')).to_be_visible()
        pages[view] = Text(page.locator('.gm-career-view').inner_text())
    return pages


def weekly_words(pages):
    return {view: sorted({text[max(0, m.start() - 30):m.end() + 30].replace('\n', ' | ') for m in WEEKLY.finditer(text)})
            for view, text in pages.items() if WEEKLY.search(text)}


def career(browser, league, club):
    weekly = league is None
    page = browser.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(URL)
    button(page, 'New GM Career').click(); button(page, 'Confirm manager profile').click()
    toggle = button(page, 'Change league')
    if toggle.is_visible() and toggle.get_attribute('aria-expanded') != 'true':
        toggle.click()
    if league:
        page.get_by_role('button', name=re.compile('^' + re.escape(league) + ' · ')).click()
    button(page, f'View club offer: {club}').click()
    expect(page.get_by_text('Who makes the weekly calls?' if weekly else 'Who makes the day-to-day calls?', exact=True)).to_be_visible()
    button(page, 'Accept job').click()
    expect(page.locator('.gm-career-view')).to_be_visible()
    saved(page)

    first, second = ('Tuesday', 'Thursday') if weekly else ('Prep slot 2', 'Prep slot 4')
    start = tour(page)
    dashboard, training, staff = start['Dashboard'], start['Training'], start['Staff']
    for phrase in (f'{first} practice', f'{second} practice',
                   'This week’s practice' if weekly else 'Practice before this game',
                   'Who runs the week' if weekly else 'Who runs preparation',
                   'Weekly default: Balanced' if weekly else 'Default practice: Balanced',
                   'Plan This Week’s Practice' if weekly else 'Plan Practice for the Opener'):
        assert phrase in dashboard, (club, phrase)
    for phrase in ('Weekly training' if weekly else 'Game-by-game training', f'Individual training · {second}',
                   f'{second} assignment', f'Applies to {first} and {second}'):
        assert phrase in training, (club, phrase)
    for phrase in ('Weekly practice lead' if weekly else 'Practice lead', f'{first} recurring choice', f'{second} recurring choice'):
        assert phrase in staff, (club, phrase)

    # The calendar strip and the practice controls name the same two slots.
    button(page, 'Dashboard').click()
    strip = page.locator('.gm-calendar-days li').filter(has_text='practice')
    expect(strip).to_have_count(2)
    assert [item.get_attribute('title').split(':')[0] for item in strip.all()] == [first, second], club

    # Choose the first practice and let it happen: its report keeps the slot's name.
    page.get_by_label(f'{first} practice').select_option('Offense')
    step = button(page, 'Advance One Day' if weekly else 'Advance Prep Slot')
    for _ in range(2):
        step.click()
        saved(page)
    after_practice = tour(page)
    assert f'{first} complete: Manager · Attack' in after_practice['Dashboard'], club
    assert f'{first} complete' in after_practice['Staff'], club
    # Once the second practice has gone, the individual session says so in the calendar's own words.
    for _ in range(2):
        step.click()
        saved(page)
    button(page, 'Training').click()
    expect(page.get_by_text('This week’s Thursday session has passed.' if weekly else 'Prep slot 4 has passed for this game.',
                            exact=True)).to_be_visible()

    button(page, 'Dashboard').click()
    button(page, 'Quick Sim My Next Game').click()
    saved(page)
    after_game = tour(page)
    for phrase in (f'{first} practice', f'{second} practice'):
        assert phrase in after_game['Results'], (club, phrase)

    # A cold reload reads the same words from the saved career.
    page.reload()
    button(page, 'Continue').click()
    expect(page.locator('.gm-career-view')).to_be_visible()
    reloaded = tour(page)
    assert f'{first} practice' in reloaded['Results'] and f'{second} practice' in reloaded['Dashboard'], club

    found = [weekly_words(pages) for pages in (start, after_practice, after_game, reloaded)]
    if weekly:
        assert all('Dashboard' in stage and 'Training' in stage and 'Staff' in stage for stage in found), found
    else:
        assert not any(found), (club, found)
    assert not errors, errors
    page.context.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=['--no-sandbox', '--no-zygote'])
    for league, club in (('FPL', 'Paris Muses'), ('NABL', 'Orlando Comets'), ('OPS', 'Sydney Fanfare'), (None, 'Bristol Breakers')):
        career(browser, league, club)
    browser.close()
print('Practice is named by prep slot in France, North America and Australia and by weekday in Britain, through a practice, '
      'a game and a reload.')
