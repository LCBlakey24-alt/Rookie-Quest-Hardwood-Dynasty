"""Open every selectable stock club offer in the real GM career menu."""
import asyncio
import os
from playwright.async_api import async_playwright, expect

url = os.getenv('GAME_URL', 'http://127.0.0.1:4173/')

def button(page, label):
    return page.get_by_role('button', name=label, exact=True)

async def show_leagues(page):
    toggle = button(page, 'Change league')
    if await toggle.is_visible() and await toggle.get_attribute('aria-expanded') != 'true':
        await toggle.click()

async def check_league(browser, league, observed, semaphore):
    async with semaphore:
        page = await browser.new_page(viewport={'width': 1440, 'height': 900})
        page.set_default_timeout(15000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            await page.goto(url)
            await button(page, 'New GM Career').click(); await button(page, 'Confirm manager profile').click()
            await show_leagues(page)
            await button(page, league).click()
            grid = page.get_by_role('region', name='Starting clubs')
            await expect(grid).to_be_visible()
            labels = await grid.locator('[data-club-offer]').evaluate_all(
                '(buttons) => buttons.map(b => b.getAttribute("aria-label"))')
            assert labels and len(set(labels)) == len(labels), (league, labels)
            for label in labels:
                name = label.removeprefix('View club offer: ')
                await button(page, label).click()
                await expect(page.get_by_role('heading', name=name, exact=True)).to_be_visible()
                budget = page.get_by_role('region', name='Opening budget')
                await expect(budget).to_contain_text('Room for new wages')
                await expect(button(page, 'Accept job')).to_be_enabled()
                observed.add((league, name))
                await button(page, 'Back to clubs').click()
            assert not errors, errors
            print(f'{league}: {len(labels)} club offers accessible with a budget and enabled Accept job', flush=True)
        finally:
            await page.context.close()

async def run():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
        try:
            page = await browser.new_page(viewport={'width':1440,'height':900})
            await page.goto(url)
            await button(page, 'New GM Career').click(); await button(page, 'Confirm manager profile').click()
            await show_leagues(page)
            league_buttons = await page.locator('.competition-choice').evaluate_all(
                '(buttons) => buttons.map(b => b.getAttribute("aria-label"))')
            await page.context.close()
            expected = int(os.getenv('EXPECTED_CLUBS','290'))
            assert len(league_buttons) == 17, league_buttons
            observed = set()
            results=await asyncio.gather(*(check_league(browser, league, observed, semaphore)
                for semaphore in [asyncio.Semaphore(4)] for league in league_buttons),return_exceptions=True)
            assert not [result for result in results if result is not None], results
            assert len(observed) == expected, len(observed)
            print(f'{expected}/{expected} club offers across {len(league_buttons)} leagues', flush=True)
        finally:
            await browser.close()

if __name__ == '__main__':
    asyncio.run(run())
