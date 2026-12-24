"""Laptop scrolling and keyboard-only escape from the worldwide club search."""
import os
from playwright.sync_api import expect, sync_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
    for width, height in [(1280, 720), (1024, 600), (390, 844)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL)
        page.get_by_role('button', name='New GM Career', exact=True).click()
        search = page.get_by_role('searchbox', name='Search all clubs')
        expect(search).to_be_visible()
        page.evaluate('window.scrollTo(0, 0)')
        page.mouse.move(width // 2, height // 2)
        page.mouse.wheel(0, 650)
        page.wait_for_function('window.scrollY > 0')
        page.mouse.wheel(0, -2000)
        page.wait_for_function('window.scrollY === 0')
        search.focus()
        page.keyboard.press('ArrowDown')
        assert page.evaluate("!document.activeElement.matches('.club-search input')"), 'ArrowDown trapped in search'
        assert page.evaluate("!!document.activeElement.closest('.gm-setup-page')")
        search.focus()
        page.keyboard.press('ArrowUp')
        assert page.evaluate("!document.activeElement.matches('.club-search input')"), 'ArrowUp trapped in search'
        search.focus()
        search.fill('orlando')
        search.evaluate('el => el.setSelectionRange(4, 4)')
        page.keyboard.press('ArrowLeft')
        expect(search).to_be_focused()
        assert search.evaluate('el => el.selectionStart') == 3
        page.keyboard.press('ArrowDown')
        assert page.evaluate("!document.activeElement.matches('.club-search input')")
        offer = page.get_by_role('button', name='View club offer: Orlando Comets', exact=True)
        expect(offer).to_be_visible()
        search.focus()
        page.keyboard.press('Escape')
        expect(page.locator('.shortlist-switch')).to_be_focused()
        expect(search).to_have_value('orlando')
        if width >= 1024:
            search.fill('')
            search.focus()
            page.keyboard.press('ArrowRight')
            expect(page.locator('.shortlist-switch')).to_be_focused()
            page.keyboard.press('ArrowLeft')
            expect(search).to_be_focused()
        search.fill('orlando')
        offer.click()
        expect(page.get_by_role('heading', name='Orlando Comets', exact=True)).to_be_focused()
        page.get_by_role('button', name='Back to clubs').click()
        expect(offer).to_be_focused()
        expect(search).to_have_value('orlando')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
        page.reload()
        page.get_by_role('button', name='New GM Career', exact=True).click()
        expect(search).to_be_visible()
        assert not errors, errors
        page.close()
        print(f'{width}x{height}: wheel, search arrows/caret/Esc, club offer and reload passed', flush=True)
    browser.close()
