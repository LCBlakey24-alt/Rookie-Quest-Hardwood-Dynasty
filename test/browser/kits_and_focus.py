"""Kit editing, modal focus and standard controller input on one Bristol save."""
import os
from playwright.sync_api import expect, sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""(() => {
      const pad = { connected: true, mapping: 'standard', buttons: Array.from({length: 16}, () => ({pressed: false})) };
      Object.defineProperty(navigator, 'getGamepads', {value: () => [pad]});
      window.pressPad = async index => {
        pad.buttons[index].pressed = true;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        pad.buttons[index].pressed = false;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      };
    })()""")
    page.goto(os.environ.get("GAME_URL", "http://127.0.0.1:4173"))
    def button(name):
        return page.get_by_role("button", name=name, exact=True)
    def press(index):
        page.evaluate("i => window.pressPad(i)", index)
    button("New GM Career").click(); button("Confirm manager profile").click()
    button("View club offer: Bristol Breakers").click()
    button("Accept job").click()
    email = page.get_by_role("button", name="Email", exact=False).first
    email.focus()
    press(0)
    phone = page.get_by_role("dialog", name="GM phone")
    expect(phone).to_be_visible()
    press(13)
    assert page.evaluate("document.activeElement.closest('dialog') !== null")
    press(1)
    expect(phone).not_to_be_visible()
    expect(email).to_be_focused()
    page.keyboard.press("ArrowRight")
    assert not email.evaluate("e => e === document.activeElement")

    page.set_viewport_size({"width": 390, "height": 844})
    studio = page.locator("details.club-kit-preview")
    studio.locator("summary").click()
    button("Edit kits").click()
    side = studio.get_by_role("combobox", name="Strip", exact=True)
    side.focus()
    # Pad dropdowns: A opens, the D-pad picks, A keeps the choice.
    press(0)
    press(15)
    expect(side).to_have_value("away")
    press(15)
    expect(side).to_have_value("alternate")
    press(0)
    expect(side).not_to_have_attribute("data-controller-editing", "")
    studio.get_by_label("Chest text").fill("HARBOUR")
    studio.get_by_label("Shirt & shorts colour").fill("#2a1633")
    studio.get_by_role("textbox", name="Number colour", exact=True).fill("#2a1633")
    studio.get_by_role("combobox", name="Number outline", exact=True).select_option("none")
    studio.get_by_label("Kit trim").fill("#77ddcc")
    font = studio.get_by_role("button", name="Wordmark font", exact=True)
    font.focus()
    press(0)
    gallery = page.get_by_role("dialog", name="Jersey fonts")
    expect(gallery.get_by_role("button", name="Use club font")).to_be_focused()
    samples = gallery.locator(".club-type-card")
    expect(samples).to_have_count(12)
    assert samples.locator(".club-type-sample").all_text_contents() == ["HARBOUR"] * 12
    press(13)
    expect(gallery.locator(".club-type-card:focus")).to_have_count(1)
    press(0)
    expect(gallery).not_to_be_visible()
    expect(font).to_be_focused()
    font.press("Enter")
    gallery.get_by_role("button", name="Use club font").press("Enter")
    expect(font).to_contain_text("Barlow Condensed")
    font.press("Enter")
    gallery.get_by_role("button", name="Cinzel", exact=True).press("Enter")
    expect(font).to_be_focused()
    studio.get_by_label("Kit pattern").select_option("tide")
    expect(studio.get_by_role("status").filter(has_text="number may be hard to read")).to_be_visible()
    button("Save kits").click()
    expect(studio.get_by_role("status")).to_have_text("Kits saved.")
    page.reload()
    button("Continue").click()
    studio.locator("summary").click()
    alt = studio.locator("figure").filter(has_text="Alternate")
    expect(alt.locator(".kit-wordmark")).to_have_text("HARBOUR")
    assert "Cinzel" in alt.locator(".kit-wordmark").evaluate("e => getComputedStyle(e).fontFamily")
    assert alt.get_attribute("data-pattern") == "tide"
    assert alt.get_attribute("data-kit-body") == "#2a1633"
    assert alt.locator(".kit-number").get_attribute("fill") == "#2a1633"
    shorts = alt.locator('[data-kit-garment="shorts"]')
    assert shorts.get_attribute("stroke") == "#77ddcc"
    assert shorts.bounding_box()["height"] > 25
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    assert not errors, errors
    browser.close()
    print("Bristol kits, controller selection, modal focus return and 390px layout passed.")
