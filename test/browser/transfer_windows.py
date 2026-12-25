"""Open a live race in every league, export and reimport the career, then challenge a bidder.

Optional TRANSFER_TOUR names a directory for the seventeen untouched mid-window saves.
The subsequent playtest always runs in a separate, disposable browser profile.
"""
import asyncio
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.async_api import async_playwright, expect
from all_club_offers import button, show_leagues, url


async def saved(page):
    await expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=60000)
    await expect(page.locator('.save-status[role=alert]')).to_have_count(0)


async def open_market(page):
    await button(page, 'Transfer market').click()
    market = page.locator('.market-page')
    await button(market, 'Recruit players').click()
    board = market.get_by_label('Active rival bids')
    await button(board, 'Show all bids').click()
    cards = board.get_by_role('article')
    await expect(cards).to_have_count(6)
    return market, cards


async def play(browser, league, destination, limit):
    async with limit:
        errors = []
        key = league.split(' · ')[0]
        path = destination / (key + '.json')

        async def launch():
            page = await browser.new_page(viewport={'width': 1440, 'height': 960}, reduced_motion='reduce')
            page.set_default_timeout(45000)
            page.on('pageerror', lambda e: errors.append(str(e)))
            await page.goto(url)
            return page

        page = await launch()
        try:
            await button(page, 'New GM Career').click(); await button(page, 'Confirm manager profile').click()
            await show_leagues(page)
            await button(page, league).click()
            preferred = {'BSBL': 'Sheffield Steel', 'NABL': 'Orlando Comets'}.get(key)
            offer = button(page, 'View club offer: ' + preferred) if preferred else page.locator('[data-club-offer]').first
            name = (await offer.get_attribute('aria-label')).removeprefix('View club offer: ')
            await offer.click()
            title = 'Market · ' + name
            await page.get_by_label('Career name').fill(title)
            await button(page, 'Accept job').click()
            await button(page, 'Transfer market').click()
            deadline = await page.locator('.market-numbers dt').last.text_content()
            games = max(4, int(deadline.split()[-1]) // 4)
            await button(page, 'Dashboard').click()
            for _ in range(games):
                await button(page, 'Quick Sim My Next Game').click()
                await saved(page)
            market, cards = await open_market(page)
            original = await cards.all_inner_texts()
            fund = await market.locator('.market-numbers dd').first.inner_text()
            await button(page, 'Main menu').click()
            await button(page, 'Load Game').click()
            async with page.expect_download() as download:
                await button(page, 'Export ' + title).click()
            await (await download.value).save_as(path)
            book = json.loads(path.read_text())['careerHistory']['transferMarket']
            assert len({r['playerId'] for r in book['races']}) == len(book['races']) == 6
            assert all(r['announced'] and r['expires'] == games + 3 for r in book['races'])
            assert not book.get('offer') and not book['moves']
            await page.context.close()

            page = await launch()
            await button(page, 'Load Game').click()
            await page.get_by_label('Import a save file').set_input_files(path)
            await page.get_by_label('Career name').fill('Race test ' + key)
            await button(page, 'Import and continue').click()
            await saved(page)
            market, cards = await open_market(page)
            assert await cards.all_inner_texts() == original
            assert await market.locator('.market-numbers dd').first.inner_text() == fund
            # Use only public offers and the club's own available budget.
            players = await cards.locator('h4').all_text_contents()
            outcome = 'No affordable bid'
            for index, player in enumerate(players):
                await button(cards.nth(index), 'Approach ' + player).click()
                await expect(market.locator('.ts-profile h3')).to_have_text(player)
                await button(market, 'Improve on rival').click()
                if not await button(market, 'Send offer').is_enabled():
                    await expect(market.locator('.ts-profile .warning')).to_be_visible()
                    continue
                await button(market, 'Send offer').click()
                await button(market, 'Show all bids').click()
                await expect(cards).to_have_count(5)
                other = await cards.first.locator('h4').text_content()
                await button(cards.first, 'Shortlist rival target ' + other).click()
                await saved(page)
                if await button(market, 'Request medical').count():
                    await button(market, 'Request medical').click()
                    if await button(market, 'Confirm transfer').is_enabled():
                        await button(market, 'Confirm transfer').click()
                        await expect(market.locator('.market-log article h4')).to_have_text(player)
                        outcome = 'Signed ' + player
                if not outcome.startswith('Signed'):
                    await button(market, 'Withdraw offer').click()
                    outcome = 'Withdrew from ' + player
                await saved(page)
                await page.reload()
                await button(page, 'Continue').click()
                await button(page, 'Transfer market').click()
                await button(market, 'Shortlist').click()
                await expect(market.locator('.market-compare')).to_contain_text(other)
                if outcome.startswith('Signed'):
                    await button(page, 'Roster').click()
                    await expect(button(page, player)).to_be_visible()
                break
            assert not errors, errors
            print(key, name, games, 'games', fund, '·', outcome, flush=True)
            return outcome
        finally:
            await page.context.close()


async def main():
    with TemporaryDirectory() as temp:
        destination = Path(os.getenv('TRANSFER_TOUR', temp))
        destination.mkdir(exist_ok=True, parents=True)
        async with async_playwright() as runner:
            browser = await runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
            try:
                page = await browser.new_page()
                await page.goto(url)
                await button(page, 'New GM Career').click(); await button(page, 'Confirm manager profile').click()
                await show_leagues(page)
                leagues = await page.locator('.competition-choice').evaluate_all(
                    '(rows) => rows.map(row => row.getAttribute("aria-label"))')
                await page.context.close()
                assert len(leagues) == 17
                limit = asyncio.Semaphore(2)
                results = await asyncio.gather(*(play(browser, name, destination, limit) for name in leagues),
                                               return_exceptions=True)
                failures = [(name, result) for name, result in zip(leagues, results) if isinstance(result, Exception)]
                assert not failures, failures
                print('Reopened 17 careers and 102 live bids.', flush=True)
            finally:
                await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
