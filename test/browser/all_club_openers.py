"""Start a fresh named career, play the opener and reload it for every club."""
import asyncio
import os
from playwright.async_api import async_playwright, expect
from all_club_offers import button, show_leagues, url

async def discover(browser):
    page = await browser.new_page(viewport={'width':1440,'height':900})
    try:
        await page.goto(url)
        await button(page, 'New GM Career').click()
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

async def check(browser, league, name):
    page = await browser.new_page(viewport={'width':1440, 'height':900})
    page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    stage = 'pick club'
    try:
        await page.goto(url,wait_until='domcontentloaded')
        await button(page, 'New GM Career').click()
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
