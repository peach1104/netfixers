"""End-to-end check of the mission loop in a real browser.

Run from the project folder:
    python3 -m http.server 8000      (in one terminal)
    python3 tests/e2e.py             (in another)
Needs: pip install playwright && playwright install chromium
"""
import hashlib, json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

# The browser test uses made-up codes, never the real lab codes (this folder may be
# public). It serves missions.json with the real checkpoint hashes swapped for these.
TEST_CODES = {
    "layer1": {0: "TEST-0-ZZZ", 33: "TEST-33-AAA", 67: "TEST-67-BBB", 100: "TEST-100-CCC"},
    "layer2": {0: "TEST2-0-ZZZ", 25: "TEST2-25-AAA", 50: "TEST2-50-BBB", 75: "TEST2-75-CCC", 100: "TEST2-100-DDD"},
}
data = json.loads((Path(__file__).parent.parent / "data/missions.json").read_text(encoding="utf-8"))
for m in data["missions"]:
    if m.get("checkpoints"):
        assert sorted(TEST_CODES[m["id"]]) == [c["percent"] for c in m["checkpoints"]], m["id"]
        m["checkpoints"] = [{"percent": p, "codeHash": hashlib.sha256(c.encode()).hexdigest()}
                            for p, c in TEST_CODES[m["id"]].items()]
TEST_DATA = json.dumps(data)

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/fonts.g*/**", lambda r: r.abort())  # work offline
    page.route("**/data/missions.json", lambda r: r.fulfill(status=200, content_type="application/json", body=TEST_DATA))

    # 0. Main menu: fresh player sees "Start shift".
    page.goto(f"{BASE}/index.html")
    expect(page.locator("#start-btn")).to_have_text("Start shift")

    # 1. Fresh dashboard: 0%, Layer 1 open; Layer 2 waits for Layer 1; Layers 3-4 locked.
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("0")
    expect(page.locator("#progress-count")).to_have_text("0 / 2 layers restored")
    expect(page.locator(".layer.open")).to_have_count(1)
    expect(page.get_by_role("img", name="Locked")).to_have_count(3)
    expect(page.locator("#layer-stack")).to_contain_text("restore L1 Network Access first")

    # 1b. Layer 2 can't be opened directly before Layer 1 is restored.
    page.goto(f"{BASE}/mission.html?id=layer2")
    expect(page.locator("#load-error-text")).to_contain_text("Network Access layer is restored")
    page.goto(f"{BASE}/dashboard.html")

    # 2. Open the incident from the dashboard.
    page.get_by_role("link", name="Investigate").click()
    expect(page).to_have_url(f"{BASE}/mission.html?id=layer1")
    expect(page.locator("#m-status")).to_have_text("Unresolved")

    # 3. Hints reveal one at a time and survive a reload.
    page.get_by_role("button", name="Request hint 1").click()
    expect(page.locator("#hint-list li")).to_have_count(1)
    page.reload()
    expect(page.locator("#hint-list li")).to_have_count(1)
    expect(page.locator("#hint-count")).to_have_text("1 / 3 used")

    code = page.get_by_label("// Submit validation code")
    submit = page.get_by_role("button", name="Submit code")

    # 4. Empty and wrong codes are rejected; nothing is saved.
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("Enter the code")
    code.fill("WRONG-CODE")
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("doesn't match")
    expect(page.locator("#cp-percent")).to_have_text("0%")
    expect(page.locator("#cp-steps li.reached")).to_have_count(0)

    # 4b. The 0% start code: accepted, lights the first dot, progress stays 0%.
    code.fill("TEST-0-ZZZ")
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("Start code accepted")
    expect(page.locator("#cp-percent")).to_have_text("0%")
    expect(page.locator("#cp-steps li.reached")).to_have_count(1)
    code.fill("TEST-0-ZZZ")
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("already recorded")
    page.reload()
    expect(page.locator("#cp-steps li.reached")).to_have_count(1)

    # 5. Checkpoint 33% (lower case, extra spaces): progress rises, incident stays open.
    code.fill("  test-33-aaa ")
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("Checkpoint 33% reached")
    expect(page.locator("#cp-percent")).to_have_text("33%")
    expect(page.locator("#m-status")).to_have_text("In progress · 33%")
    expect(page.locator("#debrief-text")).to_be_hidden()

    # 5b. Dashboard shows 17% overall (33% of one of two labs) and 33% on the Layer 1 row.
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("17")
    expect(page.locator(".layer.open .layer-state")).to_contain_text("33% restored")
    expect(page.get_by_role("link", name="Continue", exact=True)).to_be_visible()
    page.goto(f"{BASE}/mission.html?id=layer1")

    # 5c. Checkpoint 67%, then the old 33% code does not lower progress.
    code.fill("TEST-67-BBB")
    submit.click()
    expect(page.locator("#cp-percent")).to_have_text("67%")
    code.fill("TEST-33-AAA")
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("already recorded")
    expect(page.locator("#cp-percent")).to_have_text("67%")
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("34")
    page.goto(f"{BASE}/mission.html?id=layer1")

    # 5d. Checkpoint 100% closes the incident.
    code.fill("TEST-100-CCC")
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("Final checkpoint reached")
    expect(page.locator("#m-status")).to_have_text("Resolved")
    expect(page.locator("#debrief-text")).to_be_visible()

    # 6. Still resolved after a reload.
    page.reload()
    expect(page.locator("#m-status")).to_have_text("Resolved")
    expect(page.locator("#code-input")).to_be_disabled()

    # 7. Dashboard: Layer 1 restored (50% overall), Layer 2 now open as the next incident.
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("50")
    expect(page.locator("#progress-count")).to_have_text("1 / 2 layers restored")
    expect(page.locator(".layer.done")).to_have_count(1)
    expect(page.locator(".layer.open")).to_have_count(1)
    expect(page.get_by_role("img", name="Locked")).to_have_count(2)
    expect(page.locator("#incident-number")).to_have_text("Incident #002")
    expect(page.locator("#incident-title")).to_have_text("The New Department")

    # 7a. Lab 2: open it from the incident card and run through all five checkpoints.
    page.get_by_role("link", name="Open ticket").click()
    expect(page).to_have_url(f"{BASE}/mission.html?id=layer2")
    expect(page.locator("#m-eyebrow")).to_contain_text("Incident #002 // L2 Internet // Lab 2")
    expect(page.locator("#m-status")).to_have_text("Unresolved")
    expect(page.locator("#cp-steps li")).to_have_count(5)
    expect(page.locator("#code-input")).to_have_attribute("placeholder", "LAB02-00-000")
    expect(page.locator("#m-topology")).to_be_visible()
    page.wait_for_function("document.getElementById('m-topology').complete")
    assert page.eval_on_selector("#m-topology", "i => i.naturalWidth") > 0, "Lab 2 topology image did not load"
    assert page.request.get(f"{BASE}/assets/layer2.pka").status == 200, "Lab 2 .pka missing"
    code.fill("TEST-33-AAA")  # a Lab 1 code does not count for Lab 2
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("doesn't match")
    code.fill("TEST2-0-ZZZ")
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("Next checkpoint 25%")
    for pct in (25, 50, 75):
        code.fill(TEST_CODES["layer2"][pct])
        submit.click()
        expect(page.locator("#cp-percent")).to_have_text(f"{pct}%")
    expect(page.locator("#m-status")).to_have_text("In progress · 75%")
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("88")
    expect(page.locator(".layer.open .layer-state")).to_contain_text("75% restored")
    page.goto(f"{BASE}/mission.html?id=layer2")
    code.fill("TEST2-100-DDD")
    submit.click()
    expect(page.locator("#m-status")).to_have_text("Resolved")
    expect(page.locator("#debrief-text")).to_contain_text("IPv4")

    # 7b. Both labs done: 100%, no open incident, main menu offers to continue.
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("100")
    expect(page.locator(".layer.done")).to_have_count(2)
    expect(page.locator("#incident-card")).to_be_hidden()
    page.goto(f"{BASE}/index.html")
    expect(page.locator("#start-btn")).to_have_text("Continue shift")
    expect(page.locator("#resume-note")).to_have_text("Network 100% restored")

    # 7b2. How to play: four steps, linked from every game page, green on keyboard focus.
    page.goto(f"{BASE}/howto.html")
    steps = page.locator(".howto-steps > li")
    expect(steps).to_have_count(4)
    expect(steps.nth(0).locator(".howto-title")).to_have_text("Open an incident")
    expect(steps.nth(3).locator(".howto-title")).to_have_text("Enter the codes")
    for i in range(4):
        expect(steps.nth(i).locator(".howto-desc")).to_be_visible()
    expect(page.get_by_role("link", name="Start shift")).to_have_attribute("href", "dashboard.html")
    expect(page.locator('nav a[href="howto.html"]')).to_have_attribute("aria-current", "page")
    page.wait_for_timeout(2600)  # let the load animation finish
    steps.nth(1).focus()
    page.wait_for_timeout(400)
    bg = steps.nth(1).locator(".howto-num").evaluate("e => getComputedStyle(e).backgroundColor")
    assert bg == "rgb(52, 211, 153)", f"focused step should turn green, got {bg}"
    for path in ["index.html", "dashboard.html", "mission.html?id=layer1", "about.html"]:
        page.goto(f"{BASE}/{path}")
        expect(page.locator('nav a[href="howto.html"]')).to_have_text("How to play")
    page.goto(f"{BASE}/index.html")
    expect(page.locator('main a[href="howto.html"]')).to_be_visible()
    assert "howto.html" not in page.request.get(f"{BASE}/group01.html").text(), "group01.html must stay single-file"

    # 7b3. Reduced motion: every step is visible straight away.
    rm = browser.new_page(reduced_motion="reduce")
    rm.route("**/fonts.g*/**", lambda r: r.abort())
    rm.goto(f"{BASE}/howto.html")
    ops = rm.eval_on_selector_all(".howto-steps > li", "els => els.map(e => getComputedStyle(e).opacity)")
    assert ops == ["1", "1", "1", "1"], f"reduced motion should show all steps, got {ops}"
    rm.close()

    # 7c. About page has the guide's required sections, in order.
    page.goto(f"{BASE}/about.html")
    ids = page.eval_on_selector_all("main section[id]", "els => els.map(e => e.id)")
    assert ids[:6] == ["team", "summary", "features", "technology", "audience", "visuals"], ids

    # 7d. Every same-site link on every page points to a file that exists.
    for path in ["index.html", "dashboard.html", "mission.html?id=layer1", "mission.html?id=layer2", "about.html", "howto.html"]:
        page.goto(f"{BASE}/{path}")
        hrefs = page.eval_on_selector_all("a[href]", "els => els.map(a => a.href)")
        for h in hrefs:
            if h.startswith(BASE) and "#" not in h.split("/")[-1][:1]:
                url = h.split("#")[0]
                if url.endswith((".pka",)):
                    continue  # mission files are added by the team
                status = page.request.get(url).status
                assert status == 200, f"{path} links to {h} -> {status}"

    # 8. Bad ids and locked layers show a clear error, not a broken page.
    for query, text in [("?id=nope", 'no incident with the id "nope"'),
                        ("?id=layer3", "still locked"),
                        ("", "No incident was chosen")]:
        page.goto(f"{BASE}/mission.html{query}")
        expect(page.locator("#load-error-text")).to_contain_text(text)

    # 8b. The game name is in the nav and the title of every page (also on the error state).
    for path in ["index.html", "dashboard.html", "mission.html?id=layer1", "mission.html?id=nope", "about.html", "group01.html", "howto.html"]:
        page.goto(f"{BASE}/{path}")
        expect(page.locator("nav .brand")).to_contain_text("NetFixers")
        assert "NetFixers" in page.title(), f"{path} title lacks the game name: {page.title()}"

    # 8c. Progress saved by earlier builds is ignored: a fresh start shows 0%.
    page.goto(f"{BASE}/index.html")
    page.evaluate("""() => {
      localStorage.clear();
      localStorage.setItem('troubleQuest.progress.v2', JSON.stringify({percent:{layer1:100}, started:['layer1']}));
    }""")
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("0")
    expect(page.locator("#layer-stack a.btn", has_text="Review")).to_have_count(0)

    # 9. Phone width: no sideways scrolling.
    page.set_viewport_size({"width": 375, "height": 800})
    page.evaluate("localStorage.setItem('netFixers.progress.v1', JSON.stringify({percent:{layer1:100}, started:['layer1']}))")
    for path in ["index.html", "dashboard.html", "mission.html?id=layer1", "mission.html?id=layer2", "about.html", "group01.html", "howto.html"]:
        page.goto(f"{BASE}/{path}")
        page.wait_for_timeout(200)
        wide = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
        assert not wide, f"{path} scrolls sideways at phone width"

    browser.close()

assert not errors, f"JavaScript errors: {errors}"
print("All end-to-end checks passed.")
