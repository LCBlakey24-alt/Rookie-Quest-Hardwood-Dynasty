"""Check the stock Bristol uniform in the real GM club offer."""
import asyncio
import os

from playwright.async_api import async_playwright, expect


async def run():
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(
            executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox"]
        )
        page = await browser.new_page(viewport={"width": 1440, "height": 900})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        await page.goto(os.getenv("GAME_URL", "http://127.0.0.1:4173/"))
        await page.get_by_role("button", name="New GM Career", exact=True).click()
        await page.get_by_role("button", name="View club offer: Bristol Breakers", exact=True).click()
        offer = page.locator("details.club-kit-preview")
        await offer.locator("summary").click()
        tailored = offer.locator('[data-tailored-kit="bristol"]')
        await expect(tailored).to_have_count(2)
        await expect(offer.locator(".club-kits figure")).to_have_count(3)
        await expect(tailored.locator("[data-kit-short-panel]")).to_have_count(2)
        await expect(tailored.locator("[data-kit-woven-patch]")).to_have_count(2)
        assert await tailored.evaluate_all("""figures => figures.every(figure => {
          const panel = figure.querySelector('[data-kit-short-panel]').getBBox();
          const badge = figure.querySelector('[data-kit-woven-patch]').getBBox();
          return badge.x + badge.width < panel.x;
        })""")
        await offer.get_by_role("button", name="Back", exact=True).click()
        await page.evaluate("document.fonts.ready")
        picker = offer.get_by_label("Preview surname")
        await picker.select_option(label="Dante Vale")
        names = tailored.locator("[data-kit-surname] textPath")
        assert await names.all_text_contents() == ["VALE", "VALE"]
        assert await tailored.evaluate_all("""figures => figures.every(figure => {
          const name = figure.querySelector('[data-kit-surname]').getBBox();
          const number = figure.querySelector('.kit-number').getBBox();
          return name.y + name.height < number.y;
        })""")
        assert not errors, errors
        await browser.close()


if __name__ == "__main__":
    asyncio.run(run())
