"""Check full-colour saved-career crests following cold Continue and Load."""
import json
import os
from playwright.sync_api import expect, sync_playwright

expect.set_options(timeout=30000)
URL = os.environ.get("GAME_URL", "http://127.0.0.1:8786")
KEY = "hoop-dynasty-manager-save-v1"
legacy = {"version": 1, "selectedTeamId": "leicester-foxes", "results": [], "tactics": {},
          "savedAt":"2026-12-06T20:00:00.000Z"}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox", "--no-zygote"])
    context = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    page = context.new_page()
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    page.evaluate("([key, raw]) => {localStorage.setItem(key, raw); localStorage.setItem(key + '-backup', raw);}", [KEY, json.dumps(legacy)])
    page.reload()

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def crest(path, club):
        card = button("Continue")
        expect(card).to_be_visible()
        expect(card).to_contain_text(club.split()[0])
        logo = card.locator(".hd-career-mark img")
        expect(logo).to_be_visible()
        assert path in logo.get_attribute("src")
        expect(logo).to_have_attribute("alt", "")
        assert logo.evaluate("(img) => img.complete && img.naturalWidth > 0")
        return logo

    def enter():
        button("Continue").click()
        expect(button("Main menu")).to_be_visible()

    crest("team-crests/leicester-foxes.svg", "Leicester Foxes")
    print("Legacy Leicester crest loaded", flush=True)
    enter()
    button("Main menu").click()
    button("Load Game").click()
    button("Make a named copy of current career").click()
    page.get_by_label("Career name").fill("Leicester crest check")
    button("Copy and continue").click()
    expect(button("Main menu")).to_be_visible()
    button("Main menu").click()
    button("New GM Career").click(); button("Confirm manager profile").click()
    button("NABL · US & Canada").click()
    button("View club offer: Orlando Comets").click()
    page.get_by_label("Career name").fill("Orlando crest check")
    button("Accept job").click()
    expect(button("Main menu")).to_be_visible()
    button("Main menu").click()
    crest("world-crests/nabl-orl.webp", "Orlando Comets")
    print("Orlando saved crest loaded", flush=True)
    page.reload()
    crest("world-crests/nabl-orl.webp", "Orlando Comets")
    enter()
    button("Main menu").click()
    button("Load Game").click()
    page.get_by_role("button", name="Open Leicester crest check", exact=True).click()
    expect(button("Main menu")).to_be_visible()
    page.reload()
    crest("team-crests/leicester-foxes.svg", "Leicester Foxes")
    print("Cold Continue and named Load crest navigation passed", flush=True)
    assert not errors, errors
    browser.close()
