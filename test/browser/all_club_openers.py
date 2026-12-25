"""Play and reload the opener for every club. TRANSFER_OPENERS=1 also exercises the first sale."""
import asyncio
import json
import os
import re
from playwright.async_api import async_playwright, expect
from all_club_offers import button, show_leagues, url

async def discover(browser):
    page = await browser.new_page(viewport={'width':1440,'height':900})
    try:
        await page.goto(url)
        await button(page, 'New GM Career').click(); await button(page, 'Confirm manager profile').click()
        await show_leagues(page)
        leagues = await page.locator('.competition-choice').evaluate_all(
            '(buttons) => buttons.map(button => button.getAttribute("aria-label"))')
        assert len(leagues) == 17
        jobs = []
        for league in leagues:
            await show_leagues(page)
            await button(page, league).click()
            grid = page.get_by_role('region', name='Starting clubs')
            await expect(grid).to_be_visible()
            clubs = await grid.locator('[data-club-offer]').evaluate_all(
                '(buttons) => buttons.map(button => button.getAttribute("aria-label"))')
            assert clubs and len(clubs) == len(set(clubs)), league
            jobs.extend((league, label.removeprefix('View club offer: ')) for label in clubs)
        return jobs
    finally:
        await page.context.close()

async def opening_sale(page, league, name):
    await button(page, 'Inbox').click()
    decisions = page.get_by_label('Transfer decisions')
    await expect(decisions.get_by_role('button')).to_have_count(1, timeout=15000)
    player = await decisions.locator('strong').text_content()
    await decisions.get_by_role('button').click()
    market = page.locator('.market-page')
    await expect(market.locator('.market-sell h3.club-identity-title')).to_have_text(player)
    bids = market.locator('.market-bid')
    count = await bids.count()
    assert count in (1, 2)
    bid = bids.first
    fund = market.locator('.market-numbers dd').first
    opening = await fund.text_content()
    buyer = await bid.locator('h4').text_content()
    source = await bid.locator('.market-origin').inner_text()
    assert 'Club approach' in source and 'Invited bid' not in source, source
    buyer_league = source.split(' · ')[0]
    meeting = await bid.locator('.market-meeting').all_inner_texts()
    if meeting:
        assert buyer_league == league.split(' · ')[0], (source, league)
        assert re.fullmatch(r'Next (opponent|meeting) · Round \d+ · (Home|Away|Neutral venue)', meeting[0].strip()), meeting
    fee = await bid.locator('.market-amount b').text_content()
    target = await bid.locator('.market-amount small').text_content()
    agent = await market.locator('.market-sell .ts-agent b').text_content()
    await button(bid, 'Accept sale').click()
    await button(bid, 'Cancel').click()
    await expect(fund).to_have_text(opening)
    await expect(bids).to_have_count(count)
    await button(bid, 'Accept sale').click()
    await button(bid, 'Confirm sale').click()
    await expect(market.locator('.market-notice')).to_contain_text('Registration confirmed.', timeout=15000)
    await expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0, timeout=30000)
    await expect(page.locator('.save-status[role=alert]')).to_have_count(0)
    closing = await fund.text_content()
    # All current exchange rates give whole display units for fees in increments of 1,000.
    start, credit, end = [int(re.sub(r'\D', '', text)) for text in [opening, fee, closing]]
    assert start + credit == end and credit > 0, (opening, fee, closing)
    await page.reload(wait_until='domcontentloaded')
    await button(page, 'Continue').click()
    await button(page, 'Transfer market').click()
    await button(market, 'Loans & deals').click()
    receipt = market.locator('.market-log article')
    await expect(receipt).to_have_count(1)
    for text in [player, buyer, fee, name]:
        await expect(receipt).to_contain_text(text)
    await expect(fund).to_have_text(closing)
    await button(page, 'Roster').click()
    await expect(page.get_by_text('Roster Management', exact=True).first).to_be_visible()
    await expect(button(page, player)).to_have_count(0)
    print('BID ' + json.dumps(dict(league=league, club=name, player=player, offers=count, agent=agent,
          buyer=buyer, buyerLeague=buyer_league, meeting=meeting, price=fee, target=target, openingFund=opening,
          finalFund=closing), ensure_ascii=False), flush=True)


async def check(browser, league, name):
    page = await browser.new_page(viewport={'width':1440, 'height':900})
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    stage = 'pick club'
    try:
        await page.goto(url,wait_until='domcontentloaded')
        await button(page, 'New GM Career').click(); await button(page, 'Confirm manager profile').click()
        await show_leagues(page)
        await button(page, league).click()
        await button(page, 'View club offer: ' + name).click()
        stage = 'accept job'
        await expect(page.get_by_role('region', name='Opening budget')).to_contain_text('Room for new wages')
        await button(page, 'Accept job').click()
        await expect(page.get_by_role('heading', name=name, exact=True)).to_be_visible()
        stage = 'play opener'
        await button(page, 'Quick Sim My Next Game').click()
        await button(page, 'Results').click()
        score = page.get_by_role('region', name='Final score', exact=True)
        await expect(score).to_contain_text(name, ignore_case=True)
        before = await score.inner_text()
        stage = 'save/reload'
        await expect(page.get_by_text('Saving career…', exact=True)).to_have_count(0)
        await expect(page.locator('.save-status[role=alert]')).to_have_count(0)
        await page.reload(wait_until='domcontentloaded')
        await button(page, 'Continue').click()
        await expect(page.get_by_role('heading', name=name, exact=True)).to_be_visible()
        await button(page, 'Results').click()
        assert before == await score.inner_text(), 'score changed after reload'
        if os.getenv('TRANSFER_OPENERS') == '1':
            stage = 'opening transfer and reload'
            await opening_sale(page, league, name)
        assert not errors, errors
        print(f'PASS {league} {name}', flush=True)
        return None
    except Exception as error:
        failure = f'{league} / {name} / {stage}: {error}'
        print(f'FAIL {failure}', flush=True)
        return failure
    finally:
        await page.context.close()

async def run():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-sandbox', '--no-zygote'])
        try:
            jobs = await discover(browser)
            expected = int(os.getenv('EXPECTED_CLUBS','290'))
            assert len(jobs) == len(set(jobs)) == expected, len(jobs)
            queue = asyncio.Queue()
            for job in jobs:
                queue.put_nowait(job)
            failures = []
            async def worker():
                while not queue.empty():
                    failure = await check(browser, *queue.get_nowait())
                    if failure:
                        failures.append(failure)
            await asyncio.gather(*(worker() for _ in range(int(os.getenv('QA_WORKERS','5')))))
            print(f'{expected-len(failures)}/{expected} browser careers played the opener and reloaded', flush=True)
            assert not failures, failures
        finally:
            await browser.close()

if __name__ == '__main__':
    asyncio.run(run())
