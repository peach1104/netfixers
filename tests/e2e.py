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
TEST_CODES = {33: "TEST-33-AAA", 67: "TEST-67-BBB", 100: "TEST-100-CCC"}
data = json.loads((Path(__file__).parent.parent / "data/missions.json").read_text(encoding="utf-8"))
for m in data["missions"]:
    if m.get("checkpoints"):
        m["checkpoints"] = [{"percent": p, "codeHash": hashlib.sha256(c.encode()).hexdigest()}
                            for p, c in TEST_CODES.items()]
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

    # 1. Fresh dashboard: 0%, Layer 1 open, three layers locked.
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("0")
    expect(page.locator("#progress-count")).to_have_text("0 / 1 layers restored")
    expect(page.locator(".layer.open")).to_have_count(1)
    expect(page.get_by_role("img", name="Locked")).to_have_count(3)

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

    # 5. Checkpoint 33% (lower case, extra spaces): progress rises, incident stays open.
    code.fill("  test-33-aaa ")
    submit.click()
    expect(page.locator("#code-msg")).to_contain_text("Checkpoint 33% reached")
    expect(page.locator("#cp-percent")).to_have_text("33%")
    expect(page.locator("#m-status")).to_have_text("In progress · 33%")
    expect(page.locator("#debrief-text")).to_be_hidden()

    # 5b. Dashboard shows 33% overall and on the Layer 1 row.
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("33")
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
    expect(page.locator("#progress-percent")).to_contain_text("67")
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

    # 7. Dashboard now shows 100% and Layer 1 restored.
    page.goto(f"{BASE}/dashboard.html")
    expect(page.locator("#progress-percent")).to_contain_text("100")
    expect(page.locator(".layer.done")).to_have_count(1)
    expect(page.locator("#incident-card")).to_be_hidden()

    # 7b. Main menu now offers to continue.
    page.goto(f"{BASE}/index.html")
    expect(page.locator("#start-btn")).to_have_text("Continue shift")
    expect(page.locator("#resume-note")).to_have_text("Network 100% restored")

    # 7c. About page has the guide's required sections, in order.
    page.goto(f"{BASE}/about.html")
    ids = page.eval_on_selector_all("main section[id]", "els => els.map(e => e.id)")
    assert ids[:6] == ["team", "summary", "features", "technology", "audience", "visuals"], ids

    # 7d. Every same-site link on every page points to a file that exists.
    for path in ["index.html", "dashboard.html", "mission.html?id=layer1", "about.html"]:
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
                        ("?id=layer2", "still locked"),
                        ("", "No incident was chosen")]:
        page.goto(f"{BASE}/mission.html{query}")
        expect(page.locator("#load-error-text")).to_contain_text(text)

    # 9. Phone width: no sideways scrolling.
    page.set_viewport_size({"width": 375, "height": 800})
    for path in ["index.html", "dashboard.html", "mission.html?id=layer1", "about.html", "group01.html"]:
        page.goto(f"{BASE}/{path}")
        page.wait_for_timeout(200)
        wide = page.evaluate("document.documentElement.scrollWidth > window.innerWidth")
        assert not wide, f"{path} scrolls sideways at phone width"

    browser.close()

assert not errors, f"JavaScript errors: {errors}"
print("All end-to-end checks passed.")
