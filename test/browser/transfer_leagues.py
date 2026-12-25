"""Sell a player and borrow from abroad through the UI in every league, including local currency and a reload."""
import asyncio
import os
import re
from pathlib import Path
from playwright.async_api import expect, async_playwright

URL = os.getenv('GAME_URL', 'http://127.0.0.1:4173/')
CAPTURES = os.getenv('LEAGUE_SCREENSHOT_DIR')


def button(area, label):
    return area.get_by_role('button', name=label, exact=True)


async def select_league(page):
    await page.goto(URL)
    await button(page, 'New GM Career').click(); await button(page, 'Confirm manager profile').click()
    toggle = button(page, 'Change league')
    if await toggle.is_visible() and await toggle.get_attribute('aria-expanded') != 'true':
        await toggle.click()


async def negotiate(page, market, budget, opening, player):
    # Work entirely in the current display currency. The club agreed to the
    # opening fee, so ask for one extra minute whenever the role permits it.
    first = market.locator('.market-bid').first
    await expect(first.locator('.market-origin')).to_contain_text('Invited bid')
    buyer = await first.locator('h4').text_content()
    price = await first.locator('.market-amount b').text_content()
    await first.get_by_role('button', name=re.compile('^Ask ')).click()
    counter = first.get_by_label('Counter fee')
    minutes = first.get_by_label('Requested minutes')
    old = int(await minutes.input_value())
    minimum = await counter.get_attribute('min')
    assert int(minimum) == int(re.sub(r'\D', '', price))
    send = button(first, 'Send counteroffer')
    changes = first.locator('.market-revision span')
    await expect(first.locator('.market-revision strong')).to_have_text(player)
    opening_delta = int(await counter.input_value()) - int(minimum)
    assert int(re.sub(r'\D', '', await changes.text_content())) == opening_delta
    await counter.fill(str(int(minimum) + 1))
    await expect(changes).to_have_text('Check terms')
    await expect(send).to_be_disabled()
    await counter.fill(minimum)
    await expect(changes).to_have_text('No change')
    await expect(send).to_be_disabled()
    if old == 28:
        await button(first, 'Cancel').click()
        return False
    await minutes.select_option(str(old + 1))
    await expect(changes).to_have_text('Same fee · +1 min/game')
    await send.click()
    await expect(first).to_contain_text('Opening offer')
    await expect(budget).to_have_text(opening)
    await expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=30000)
    await page.reload()
    await button(page, 'Continue').click()
    await button(page, 'Transfer market').click()
    await button(market, 'Your players').click()
    await button(market, 'Manage offers for ' + player).click()
    await expect(first.locator('h4')).to_have_text(buyer)
    await expect(first.locator('.market-origin')).to_contain_text('Invited bid · Final offer')
    await expect(first.locator('.market-amount b')).to_have_text(price)
    await expect(first.locator('.market-amount small')).to_have_text(str(old + 1) + ' min/game')
    await expect(first).to_contain_text('Opening offer')
    await expect(first.get_by_role('button', name=re.compile('^Ask '))).to_have_count(0)
    await expect(budget).to_have_text(opening)
    return True


async def test_league(browser, league, limit):
    async with limit:
        page = await browser.new_page(viewport={'width': 1440, 'height': 990}, reduced_motion='reduce')
        page.set_default_timeout(20000)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        key = league.split(' · ')[0]
        try:
            await select_league(page)
            await button(page, league).click()
            grid = page.get_by_role('region', name='Starting clubs')
            club = grid.locator('[data-club-offer]').first
            title = (await club.get_attribute('aria-label')).removeprefix('View club offer: ')
            await club.click()
            await button(page, 'Accept job').click()
            await button(page, 'Transfer market').click()
            market = page.locator('.market-page')
            budget = market.locator('.market-numbers dd').first
            opening = await budget.inner_text()
            assert 'FU' not in opening
            await button(market, 'Your players').click()
            players = market.locator('.market-directory button')
            for index in reversed(range(await players.count())):
                await players.nth(index).click()
                invite = button(market, 'Invite transfer offers')
                if await invite.is_enabled():
                    await invite.click()
                    if await button(market, 'Accept sale').count():
                        break
            else:
                raise AssertionError('No opening offer at ' + title)
            departing = await market.locator('.market-sell .ts-hero h3').text_content()
            revised = await negotiate(page, market, budget, opening, departing)
            print(key, 'reloaded revised role' if revised else 'cancelled at maximum role', flush=True)
            first_bid = market.locator('.market-bid').first
            amount = await first_bid.locator('.market-amount b').text_content()
            role = (await first_bid.locator('.market-amount small').text_content()).split()[0]
            await button(market, 'Accept sale').first.click()
            confirmation = first_bid.locator('.market-confirm')
            for detail in (departing, amount, role + ' minutes per game'):
                await expect(confirmation).to_contain_text(detail)
            await button(market, 'Confirm sale').click()
            await expect(market.locator('.market-log')).to_contain_text(departing)
            await expect(budget).not_to_have_text(opening)
            after_sale = await budget.inner_text()
            await button(market, 'Recruit players').click()
            await market.get_by_label('Deal type').select_option('loan')
            await market.get_by_label('League', exact=True).select_option('OPS' if key == 'JPL' else 'JPL')
            await market.get_by_label('Within budget').check()
            await market.get_by_label('Sort players').select_option('Lowest wage')
            bidders = market.locator('.ts-players button')
            for i in range(await bidders.count()):
                await bidders.nth(i).click()
                if await button(market, 'Send offer').is_enabled():
                    break
            else:
                raise AssertionError('No suitable foreign loan at ' + title)
            joining = await market.locator('.ts-profile h3').text_content()
            await button(market, 'Send offer').click()
            await button(market, 'Request medical').click()
            await button(market, 'Confirm loan').click()
            await expect(market.locator('.market-log article')).to_have_count(2)
            closing = await budget.inner_text()
            assert closing != after_sale
            if CAPTURES:
                await page.evaluate('document.fonts.ready')
                await market.screenshot(path=Path(CAPTURES) / (key + '.png'), animations='disabled')
            await button(page, 'Board & Finance').click()
            board = page.get_by_role('article', name='Transfer finances')
            await expect(board).to_contain_text(closing + ' remaining')
            await button(board, 'Open transfer market').click()
            await expect(budget).to_have_text(closing)
            await expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=30000)
            await page.reload()
            await button(page, 'Continue').click()
            await button(page, 'Transfer market').click()
            await expect(budget).to_have_text(closing)
            await button(market, 'Loans & deals').click()
            await expect(market.locator('.market-log article')).to_have_count(2)
            await button(page, 'Roster').click()
            await expect(button(page, departing)).to_have_count(0)
            await expect(button(page, joining)).to_contain_text('On loan from')
            assert not errors, errors
            print(key, title, 'sold', departing, 'borrowed', joining, 'fund', opening, '→', after_sale, '→', closing, flush=True)
        except Exception as e:
            if CAPTURES:
                await page.screenshot(path=Path(CAPTURES) / (key + '-failure.png'))
            raise AssertionError(league + ' ' + str(e)[:350] + ' ' + str(errors)) from e
        finally:
            await page.context.close()


async def main():
    async with async_playwright() as runner:
        browser = await runner.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox'])
        page = await browser.new_page()
        await select_league(page)
        leagues = await page.locator('.competition-choice').evaluate_all(
            '(buttons) => buttons.map(b => b.getAttribute("aria-label"))')
        assert len(leagues) == 17
        await page.context.close()
        limit = asyncio.Semaphore(3)
        results = await asyncio.gather(*(test_league(browser, league, limit) for league in leagues), return_exceptions=True)
        await browser.close()
        assert not [r for r in results if r], [r for r in results if r]
        print('Sales, cross-league loans, board budgets and reloaded rosters passed in all 17 leagues.')


asyncio.run(main())
