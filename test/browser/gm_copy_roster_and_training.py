"""Scouting privacy and action-first layouts on disposable Bristol career data."""
import os

from playwright.sync_api import expect, sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(os.getenv("GAME_URL", "http://127.0.0.1:4173"))

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    button("New GM Career").click(); button("Confirm manager profile").click()
    button("BSBL · Great Britain").click()
    button("View club offer: Bristol Breakers").click()
    button("Accept job").click()
    button("Roster").click()
    expect(page.get_by_role("heading", name="Squad list")).to_be_visible()
    expect(page.get_by_text("Staff report", exact=True)).to_have_count(0)
    button("Theo Banks").click()
    expect(page.get_by_role("progressbar", name="Rim protection")).to_be_visible()
    expect(page.get_by_role("progressbar", name="Corner three")).to_have_count(0)
    button("Back to roster").click()
    button("Kai Mercer").click()
    expect(page.get_by_role("progressbar", name="Passing")).to_be_visible()
    button("Open tactics & rotation").click()
    expect(page.get_by_role("heading", name="Minutes and starters")).to_be_visible()
    first = page.get_by_role("combobox", name="First player")
    expect(first).not_to_be_visible()
    page.get_by_text("Compare squad players", exact=True).click()
    expect(first).to_be_visible()
    expect(first.locator('option')).to_have_count(10)
    expect(first.locator('option').filter(has_text="Finn Gallagher")).to_have_count(0)
    second = page.get_by_role("combobox", name="Second player")
    expect(second.locator('option')).to_have_count(9)
    assert first.input_value() != second.input_value()
    first.select_option(label=second.locator('option:checked').inner_text())
    assert first.input_value() != second.input_value()
    button("Training").click()
    expect(page.get_by_role("heading", name="Weekly training")).to_be_visible()
    expect(page.get_by_role("heading", name="Monthly training calendar")).to_be_visible()
    expect(button("Clear team and player sessions")).to_be_visible()
    expect(button("Clear day to rest")).to_have_count(0)
    button("Clear team and player sessions").click()
    expect(page.get_by_text("This does not schedule rest.", exact=False)).to_be_visible()
    button("Keep sessions").click()
    expect(button("Confirm clear sessions")).to_have_count(0)
    button("Clear team and player sessions").click()
    button("Confirm clear sessions").click()
    expect(page.get_by_role("status").filter(has_text="Team and player sessions cleared.")).to_be_visible()
    assert not errors, errors
    browser.close()
print("Bristol GM roster/profile, own-squad compare privacy and training copy passed.")
