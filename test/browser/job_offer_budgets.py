"""Check two comeback pay offers and what the accepted club actually inherits."""
import os
import re
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),
                                  args=["--no-sandbox", "--no-zygote"])
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(os.environ.get("GAME_URL", "http://127.0.0.1:8831/"))
    page.get_by_role("button", name="Load Game", exact=True).click()
    page.get_by_label("Import a save file").set_input_files(os.environ["HARDWOOD_JOB_BUDGET_FIXTURE"])
    page.get_by_label("Career name").fill("Job payroll QA")
    page.get_by_role("button", name="Import and continue").click()
    expect(page.get_by_role("heading", name="GM job centre")).to_be_visible()
    page.wait_for_function("!document.body.innerText.includes('Saving career…')")
    buttons = page.get_by_role("button", name=re.compile(r"^Accept .* job$"))
    expect(buttons).to_have_count(2)
    quotes = {}
    for button in buttons.all():
        name = button.inner_text().removeprefix("Accept ").removesuffix(" job")
        offer = page.get_by_role("list", name=f"{name} annual player budget")
        quotes[name] = re.findall(r"£[\d,]+", offer.inner_text())
        assert len(quotes[name]) == 3 and int(quotes[name][0][1:].replace(",", "")) == sum(
            int(money[1:].replace(",", "")) for money in quotes[name][1:])
    assert len({quote[0] for quote in quotes.values()}) == 2
    page.reload()
    page.get_by_role("button", name="Continue", exact=True).click()
    for name, quote in quotes.items():
        assert re.findall(r"£[\d,]+", page.get_by_role("list", name=f"{name} annual player budget").inner_text()) == quote
    club = "Nottingham Outlaws"
    limit, payroll, room = quotes[club]
    page.get_by_role("button", name=f"Accept {club} job").click()
    page.get_by_role("button", name="Board & Finance", exact=True).click()
    finance = page.get_by_role("article", name="Player payroll budget")
    for row in (f"Annual player budget: {limit}", f"Already committed: {payroll}", f"{room} available per year", "club performance award: £0"):
        expect(finance).to_contain_text(row)
    assert not errors, errors
    print("Offers after reload (budget, payroll, room):", quotes)
    print("Accepted Nottingham; finance shows the same figures and no former-club bonus.")
