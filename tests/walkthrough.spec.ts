import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

const MOCK = process.env.MOCK_URL!;
const ME = { lat: 32.0765, lon: 34.776 };        // the location set in playwright.config.ts
const STOP = { lat: 32.0755, lon: 34.7752, name: "דיזנגוף סנטר/דיזנגוף" };

const test = base.extend<{ guarded: void }>({
  // Runs around every test: nothing may leave this computer, and the page may not crash.
  guarded: [async ({ context, request }, use) => {
    const crashes: string[] = [];
    context.on("weberror", (e) => crashes.push(String(e.error())));
    await context.route((url) => url.hostname !== "localhost", async (route) => {
      if (!route.request().url().startsWith("https://tiles.openfreemap.org/styles/")) return route.abort();
      return route.fulfill({ json: await (await request.get(`${MOCK}/style`)).json() });
    });
    await request.get(`${MOCK}/down?v=0`);
    await use();
    await request.get(`${MOCK}/down?v=0`);
    expect(crashes).toEqual([]);
  }, { auto: true }],
});

const buses = (page: Page) => page.locator(".bus.maplibregl-marker");
const button = (page: Page, name: string) => page.getByRole("button", { name });

/** `main` hides what does not fit, so the document never grows. Every element is measured instead, except those on the map. */
async function noOverflow(page: Page) {
  const outside = await page.evaluate(() => [...document.querySelectorAll("body *")].flatMap((el) => {
    if (el.closest(".map")) return [];
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || (r.left >= -1 && r.right <= window.innerWidth + 1)) return [];
    return [`<${el.tagName.toLowerCase()} class="${el.getAttribute("class") ?? ""}"> from ${Math.round(r.left)} to ${Math.round(r.right)}`];
  }));
  expect(outside, "elements that reach past the side of the screen").toEqual([]);
}

/** Taps the stop on the map. Stops are drawn on a canvas, so its place is worked out from the "my location" dot. */
async function openStop(page: Page) {
  const dot = page.locator(".me");
  const centre = async () => { const b = (await dot.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  // The map first glides to the rider: 18% of the height above the middle of the screen.
  await expect.poll(async () => {
    const c = await centre();
    return Math.hypot(c.x - 390 / 2, c.y - 844 * (0.5 - 0.18));
  }, { message: "the map moves to the rider" }).toBeLessThan(3);
  const at = await centre();
  const world = 512 * 2 ** 15.5;
  const y = (lat: number) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2 * world;
  const title = page.getByRole("heading", { level: 1, name: STOP.name });
  // A tap does nothing until the stops are drawn, so try again until the stop opens.
  await expect(async () => {
    if (!(await title.isVisible())) await page.mouse.click(at.x + ((STOP.lon - ME.lon) / 360) * world, at.y + y(STOP.lat) - y(ME.lat));
    await expect(title).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 40000 });
}

async function pickDestination(page: Page) {
  await button(page, "נו, לאן?").click();
  await page.getByLabel("לאן", { exact: true }).fill("תחנה מרכזית");
  await expect(page.locator(".found button")).toHaveCount(2);
  await noOverflow(page);
  await page.locator(".found button").first().click();
}

test("the map shows 5 vehicles and says how old they are", async ({ page }) => {
  await page.goto("/");
  await expect(buses(page)).toHaveCount(5);
  await expect(page.getByRole("status")).toHaveText(/מיקום מלפני כ־8 דק׳/);
  await noOverflow(page);
});

test("a stop opens, its line shows 2 buses, and the saved stop survives a reload", async ({ page }) => {
  await page.goto("/");
  await openStop(page);
  await expect(page.locator(".board .dep")).toHaveCount(4);
  await expect(page.locator(".board li", { hasText: "בת ים" })).toContainText("בוטל");
  await noOverflow(page);

  await button(page, "שמירה").click();
  await expect(button(page, "שמורה")).toBeVisible();

  await page.locator(".board .dep").first().click();
  await expect(button(page, "במפה: רק קו 5 (2)")).toBeVisible();
  await expect(buses(page)).toHaveCount(2);
  await noOverflow(page);

  await page.reload();
  await expect(page.locator(".favs li")).toHaveCount(1);
  await page.locator(".favs button", { hasText: STOP.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: STOP.name })).toBeVisible();
});

test("a search gives 2 results, a trip opens, and the saved home survives a reload", async ({ page }) => {
  await page.goto("/");
  await pickDestination(page);
  await button(page, "שמירה כבית").click();
  await button(page, "הצגת מסלולים").click();
  await expect(page.locator(".trips button")).toHaveCount(2);
  await noOverflow(page);

  await page.locator(".trips button", { hasText: "1:11" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "1:11 שע׳" })).toBeVisible();
  await expect(page.locator(".steps > li")).toHaveCount(4);   // walk, bus, walk, arrival
  await expect(page.locator(".steps")).toContainText("480");
  await button(page, "איפה האוטובוס?").click();
  await expect(buses(page)).toHaveCount(2);
  await noOverflow(page);

  await page.reload();
  await expect(page.locator(".chip").first()).toContainText("תחנה מרכזית ירושלים");
  await expect(page.locator(".chip").first()).toBeEnabled();
});

test("the payment dialog opens and closes", async ({ page }) => {
  await page.goto("/");
  await button(page, "תשלום").click();
  const dialog = page.getByRole("dialog", { name: "תשלום על הנסיעה" });
  await expect(dialog.getByRole("button")).toHaveCount(3);
  await noOverflow(page);
  await dialog.getByRole("button", { name: "סגירה" }).click();
  await expect(dialog).toBeHidden();
});

test("an outage shows a clear notice everywhere", async ({ page, request }) => {
  await request.get(`${MOCK}/down?v=1`);
  await page.goto("/");
  await expect(page.getByRole("status")).toContainText("מיקומי האוטובוסים לא זמינים כרגע");
  await expect(page.getByRole("status")).toContainText("לא הצלחנו לטעון תחנות");
  await expect(buses(page)).toHaveCount(0);
  await noOverflow(page);

  await button(page, "נו, לאן?").click();
  await page.getByLabel("לאן", { exact: true }).fill("תחנה מרכזית");
  await expect(page.locator(".found")).toHaveText("החיפוש לא זמין כרגע. כדאי לנסות שוב.");

  await page.goto("/status");
  await expect(page.locator(".status li", { hasText: "תקלה" })).toHaveCount(4);
  await noOverflow(page);
});

test("an outage while planning or at a stop is explained", async ({ page, request }) => {
  await page.goto("/");
  await openStop(page);
  await button(page, "שמירה").click();
  await button(page, "חזרה").click();
  await pickDestination(page);
  await request.get(`${MOCK}/down?v=1`);
  await button(page, "הצגת מסלולים").click();
  await expect(page.getByText("תכנון הנסיעה לא זמין כרגע. כדאי לנסות שוב בעוד רגע.")).toBeVisible();

  await button(page, "חזרה").click();
  await page.locator(".favs button", { hasText: STOP.name }).click();
  await expect(page.getByText("זמני התחנה לא זמינים כרגע. מנסים שוב כל חצי דקה.")).toBeVisible();
});

/** Everything except the map itself, which is a picture. The panel offers the same stops as a list. */
async function accessible(page: Page) {
  // Colours are measured after the animations, not halfway through a fade.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished)));
  const { violations } = await new AxeBuilder({ page }).exclude(".map").analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("a favourite line shows its next times at home, and can be removed", async ({ page }) => {
  await page.goto("/");
  await openStop(page);
  await button(page, "מועדפים: קו 5").click();
  await expect(button(page, "שמורה")).toBeVisible();   // its stop is saved with it
  await button(page, "חזרה").click();
  await expect(page.locator(".favline")).toHaveCount(1);
  await expect(page.locator(".favline")).toContainText("לפי הלוח");
  await expect(page.locator(".favline")).toContainText(/\d דק׳/);
  await noOverflow(page); await accessible(page);

  await button(page, "עריכה").click();
  await accessible(page);
  await button(page, "הסרה: קו 5").click();
  await button(page, "חזרה").click();
  await expect(page.locator(".favs li")).toHaveCount(1);
  await expect(page.locator(".favline")).toHaveCount(0);
});

test("one line with two destinations gives two favourites", async ({ page }) => {
  await page.route("**/api/departures?*", async (route) => {
    const board = await (await route.fetch()).json();
    await route.fulfill({ json: [board[0], { ...board[0], id: "other", headsign: "בת ים" }] });
  });
  await page.goto("/");
  await openStop(page);
  await button(page, "מועדפים: קו 5 לכיוון בת ים").click();
  await expect(page.locator(".star[aria-pressed=true]")).toHaveCount(1);
  await button(page, "חזרה").click();
  await expect(page.locator(".favline")).toHaveCount(1);
  await expect(page.locator(".favline")).toContainText("בת ים");
  await expect(page.locator(".favline .cube")).toHaveCount(1);   // one time, not both
});

test("favourites can be reordered and removed, and home can be set and cleared", async ({ page }) => {
  await page.addInitScript(() => {
    const stop = (n: number) => ({ id: `s${n}`, name: `תחנה ${n}`, code: `${n}`, lat: 32.07, lon: 34.77 });
    // Saved by the first version, which had no lines.
    if (!localStorage.getItem("kibi:v1")) localStorage.setItem("kibi:v1", JSON.stringify({ stops: [stop(1), stop(2), stop(3)] }));
  });
  await page.goto("/");
  const names = page.locator(".editing .to strong");
  await button(page, "עריכה").click();
  await button(page, "העברת תחנה 3 למעלה").click();
  await expect(names).toHaveText(["תחנה 1", "תחנה 3", "תחנה 2"]);
  await expect(button(page, "העברת תחנה 3 למעלה")).toBeFocused();
  await button(page, "העברת תחנה 3 למעלה").click();
  await expect(button(page, "העברת תחנה 3 למטה")).toBeFocused();
  await button(page, "הסרה: תחנה 1").click();
  await expect(names).toHaveText(["תחנה 3", "תחנה 2"]);
  await page.getByLabel("הבית", { exact: true }).fill("תחנה מרכזית");
  await page.locator(".found button").first().click();
  await noOverflow(page);

  await page.reload();
  await expect(page.locator(".favs strong")).toHaveText(["תחנה 3", "תחנה 2"]);
  await expect(page.locator(".chip").first()).toContainText("תחנה מרכזית ירושלים");
  await button(page, "עריכה").click();
  await button(page, "ניקוי הבית").click();
  await button(page, "חזרה").click();
  await expect(page.locator(".chip").first()).toContainText("הוספת כתובת");
});

test("places with names of the rider's own: add, plan to, change, remove and put back", async ({ page }) => {
  const chips = page.locator(".chips .chip strong");
  // Saved by an earlier version, which had no such places.
  await page.addInitScript(() => { if (!localStorage.getItem("kibi:v1")) localStorage.setItem("kibi:v1", JSON.stringify({ stops: [], lines: [] })); });
  await page.goto("/");
  await button(page, "+ הוספת מקום").click();
  await button(page, "שמירת המקום").click();
  await expect(page.locator(".placeform [role=alert]")).toContainText("חסר שם");
  await page.getByLabel("שם", { exact: true }).fill("סבתא");
  await button(page, "שמירת המקום").click();
  await expect(page.locator(".placeform [role=alert]")).toContainText("חסר מקום");
  await page.getByLabel("איפה", { exact: true }).fill("תחנה מרכזית");
  await page.locator(".found button").first().click();
  await button(page, "שמירת המקום").click();
  await expect(page.locator(".myplaces strong")).toHaveText(["סבתא"]);
  await noOverflow(page);
  await page.reload();
  await expect(chips).toHaveText(["הבית", "העבודה", "סבתא"]);
  await accessible(page); await page.screenshot({ path: test.info().outputPath("places-home.png") });

  // The button plans a trip there, and the place is known by its name.
  await page.locator(".chip", { hasText: "סבתא" }).click();
  await expect(page.getByLabel("לאן", { exact: true })).toHaveValue(/תחנה מרכזית/);
  await expect(page.locator(".pins")).toContainText("נשמר בשם סבתא");
  await button(page, "חזרה").click();

  await button(page, "עריכה").click();
  await button(page, "שינוי: סבתא").click();
  await page.getByLabel("שם", { exact: true }).fill("חדר כושר");
  await accessible(page); await page.screenshot({ path: test.info().outputPath("places-edit.png") });
  await page.getByLabel("שם", { exact: true }).press("Enter");
  await expect(page.locator(".myplaces strong")).toHaveText(["חדר כושר"]);
  await button(page, "הסרה: חדר כושר").click();
  await expect(page.locator(".myplaces strong")).toHaveCount(0);
  await button(page, "ביטול").click();
  await expect(page.locator(".myplaces strong")).toHaveText(["חדר כושר"]);
  await button(page, "הסרה: חדר כושר").click();
  await expect(page.locator(".myplaces strong")).toHaveCount(0);
  await button(page, "חזרה").click();
  await expect(chips).toHaveText(["הבית", "העבודה"]);

  // A destination can be named while planning.
  await page.locator(".where").click();
  await page.getByLabel("לאן", { exact: true }).fill("תחנה מרכזית");
  await page.locator(".found button").first().click();
  await button(page, "שמירה בשם…").click();
  await page.getByLabel("שם", { exact: true }).fill("הגן");
  await noOverflow(page);
  await accessible(page); await page.screenshot({ path: test.info().outputPath("places-plan.png") });
  await button(page, "שמירת המקום").click();
  await expect(page.locator(".pins")).toContainText("נשמר בשם הגן");
  await button(page, "חזרה").click();
  await expect(chips).toHaveText(["הבית", "העבודה", "הגן"]);
});

test("when nothing runs until tomorrow, the trips, the stop and home say so", async ({ page }) => {
  // Everything a day later, as on a Friday evening.
  const tomorrow = (text: string) => text.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, (t) => new Date(Date.parse(t) + 864e5).toISOString());
  for (const path of ["**/api/plan?*", "**/api/departures?*"]) await page.route(path, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: tomorrow(await r.text()) });
  });
  await page.route("**/api/estimates?*", (route) => route.fulfill({ json: [] }));
  await page.goto("/");
  await openStop(page);
  await expect(page.locator(".says")).toContainText(/עכשיו אין נסיעות.*היציאה הבאה מהתחנה: מחר, .* ב־\d\d:\d\d/);
  await expect(page.locator(".board .newday")).toHaveCount(1);
  await expect(page.locator(".board li").first()).toContainText("מחר");
  await accessible(page);
  await noOverflow(page);
  await button(page, "שמירה").click();
  await button(page, "חזרה").click();
  await expect(page.locator(".favs .note")).toContainText(/עכשיו אין נסיעות\. הבאה: מחר/);

  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  await expect(page.locator(".says")).toContainText(/עכשיו אין נסיעות.*הנסיעה הראשונה: מחר/);
  await expect(page.locator(".trips .day")).toHaveText(["מחר", "מחר"]);
  await accessible(page);
  await noOverflow(page);
  await page.locator(".trips button").first().click();
  await expect(page.locator(".sheet header .day")).toContainText("מחר, ");
});

test("what was removed can be put back, and a second tap removes nothing more", async ({ page }) => {
  await page.addInitScript(() => {
    const stop = (n: number) => ({ id: `s${n}`, name: `תחנה ${n}`, code: `${n}`, lat: 32.07, lon: 34.77 });
    const ride = (n: number) => ({ id: `r${n}`, start: "2026-12-30T08:00:00Z", from: `מוצא ${n}`, to: "יעד", lines: [{ mode: "BUS", line: "5" }], price: 8 * n });
    if (localStorage.getItem("kibi:v1")) return;
    localStorage.setItem("kibi:v1", JSON.stringify({ stops: [stop(1), stop(2), stop(3)], lines: [{ stopId: "s2", line: "5", headsign: "בת ים", mode: "BUS" }] }));
    localStorage.setItem("kibi:rides:v1", JSON.stringify([ride(1), ride(2)]));
  });
  await page.goto("/");
  await button(page, "עריכה").click();
  const names = page.locator(".editing .to strong"), undo = page.locator(".ux-toast button");
  // Two taps in the same moment, faster than the row can fold.
  await button(page, "הסרה: תחנה 2").evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(names).toHaveText(["תחנה 1", "תחנה 3"]);
  await expect(page.locator("h1")).toBeFocused();
  await expect(undo).toHaveCount(1);
  await button(page, "הסרה: תחנה 1").click();
  await expect(names).toHaveText(["תחנה 3"]);
  await noOverflow(page); await accessible(page);
  // Undoing the older one brings back its line too, and leaves the newer removal alone.
  await page.locator(".ux-toast", { hasText: "תחנה 2" }).getByRole("button").evaluate((b: HTMLElement) => b.click());
  await expect(names).toHaveText(["תחנה 3", "תחנה 2"]);
  await expect(button(page, "הסרה: קו 5")).toBeVisible();
  await page.reload();
  await button(page, "עריכה").click();
  await expect(names).toHaveText(["תחנה 3", "תחנה 2"]);
  await button(page, "חזרה").click();

  await button(page, "יומן נסיעות").click();
  const total = page.locator(".month strong .ux-sr");
  await expect(total).toHaveText("24");
  await button(page, "מחיקה: מוצא 1").click();
  await expect(total).toHaveText("16");
  await undo.click();
  await expect(total).toHaveText("24");
  await page.reload();
  await button(page, "יומן נסיעות").click();
  await expect(page.locator(".ridelog")).toHaveCount(2);
});

test("going back lands at the same place in the list", async ({ page }) => {
  await page.goto("/");
  await page.setViewportSize({ width: 390, height: 420 });   // short, so that the lists scroll
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  await expect(page.locator(".trips button")).toHaveCount(2);
  const sheet = page.locator(".sheet"), top = () => sheet.evaluate((e) => Math.round(e.scrollTop));
  await sheet.evaluate((e) => e.scrollTo(0, 150));
  await expect.poll(top).toBe(150);
  await page.locator(".trips button").first().evaluate((b: HTMLElement) => b.click());
  await expect(page.locator(".steps")).toBeVisible();
  expect(await top()).toBe(0);
  await button(page, "חזרה").click();
  await expect(page.locator(".trips button")).toHaveCount(2);
  expect(await top()).toBe(150);
});

test("trips can be sorted, and earlier and later ones added", async ({ page }) => {
  await page.goto("/");
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  const times = page.locator(".trips .line1 strong");
  await expect(times).toHaveText(["57 דק׳", "1:11 שע׳"]);
  await button(page, "החלפות").first().click();
  await expect(times).toHaveText(["1:11 שע׳", "57 דק׳"]);
  await button(page, "שעה").click();
  await button(page, "מוקדם יותר").click();
  await expect(times).toHaveText(["1:00 שע׳", "57 דק׳", "1:11 שע׳"]);
  await button(page, "מאוחר יותר").click();
  await expect(times).toHaveText(["1:00 שע׳", "57 דק׳", "1:11 שע׳", "1:00 שע׳"]);
  await expect(button(page, "מאוחר יותר")).toBeHidden();   // the mock has no more
  await noOverflow(page); await accessible(page);
});

test("trips show an estimated price, and the trip screen says when prices were checked", async ({ page }) => {
  await page.goto("/");
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  const rows = page.locator(".trips button");
  await expect(rows.filter({ hasText: "1:11" })).toContainText(/מחיר משוער: 19\s₪, תעריף רגיל/);
  await expect(rows.filter({ hasText: "57 דק׳" })).toContainText(/מחיר משוער: 35\s₪, תעריף רגיל/);   // bus 8 + train 27
  await rows.filter({ hasText: "57 דק׳" }).click();
  await expect(page.locator(".fare")).toContainText(/מחיר משוער: 35\s₪/);
  await expect(page.locator(".fare")).toContainText("תעריף רגיל, בלי הנחות. המחירים נבדקו ב־31.12.2026.");
  await expect(page.locator(".fare")).not.toContainText("חופשי יומי");
  await noOverflow(page); await accessible(page);
});

test("the price says when it may have changed and when a day pass costs less, and an unknown price is not guessed", async ({ page }) => {
  await page.route("**/api/plan?*", async (route) => {
    const found = await (await route.fetch()).json();
    const bus = found.trips[0].legs[1], walk = found.trips[1].legs[0];
    // Noon on a day after the planned price update.
    const at = (min: number) => new Date(Date.parse("2027-02-01T10:00:00Z") + min * 60000).toISOString();
    const legs = [0, 60, 120].map((m) => ({ ...bus, start: at(m), end: at(m + 50) }));
    const trip = (id: string, minutes: number, legs: unknown[]) => ({ id, start: at(0), end: at(minutes), minutes, transfers: 2, legs });
    await route.fulfill({ json: { trips: [trip("a", 170, legs), trip("b", 171, [walk, { ...legs[0], cancelled: true }]), trip("c", 172, [walk, { ...legs[0], mode: "OTHER" }])] } });
  });
  await page.goto("/");
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  const rows = page.locator(".trips button");
  await expect(rows.nth(0)).toContainText(/מחיר משוער: 57\s₪, תעריף רגיל · ייתכן שהשתנה · חופשי יומי: 37\.50\s₪/);
  await expect(rows.nth(1)).not.toContainText("₪");
  await expect(rows.nth(2)).not.toContainText("₪");
  await rows.nth(0).click();
  await expect(page.locator(".fare")).toContainText(/מחיר משוער: 57\s₪/);
  await expect(page.locator(".fare")).toContainText("ב־25.1.2027 תוכנן עדכון מחירים, אז ייתכן שהמחיר השתנה.");
  await expect(page.locator(".fare")).toContainText(/חופשי יומי עולה פחות: 37\.50\s₪/);
  await noOverflow(page); await accessible(page);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await page.emulateMedia({ colorScheme: "dark" });
  await noOverflow(page); await accessible(page);
  await button(page, "חזרה").click();
  await noOverflow(page); await accessible(page);
  await rows.nth(1).click();
  await expect(page.locator(".fare")).toHaveText("אין לנו הערכת מחיר לנסיעה הזאת.");
});

test("a shared trip opens as a filled in search, without searching by itself", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: (d: ShareData) => { (window as unknown as { sent: ShareData }).sent = d; return Promise.resolve(); } }));
  const searches: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/plan")) searches.push(r.url()); });
  await page.goto("/");
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  await page.locator(".trips button", { hasText: "1:11" }).click();
  await button(page, "שיתוף").click();
  await accessible(page);
  const sent = await page.evaluate(() => (window as unknown as { sent: ShareData }).sent);
  expect(sent.text).toContain("אוטובוס 480");
  expect(searches).toHaveLength(1);

  await page.goto("about:blank");
  await page.goto(sent.url!);
  await expect(page.getByLabel("לאן", { exact: true })).toHaveValue("תחנה מרכזית ירושלים");
  await expect(page.getByLabel("מאיפה", { exact: true })).toHaveValue("נקודת המוצא");
  await expect(button(page, "הצגת מסלולים")).toBeEnabled();
  expect(new URL(page.url()).hash).toBe("");
  expect(searches).toHaveLength(1);
});

test("a ride is added to the log, counted, exported and deleted", async ({ page }) => {
  await page.goto("/");
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  await page.locator(".trips button", { hasText: "1:11" }).click();
  await button(page, "הוספה ליומן הנסיעות").click();
  await expect(button(page, "✓ ביומן הנסיעות")).toBeVisible();
  await noOverflow(page); await accessible(page);
  await page.reload();
  await button(page, "יומן נסיעות").click();
  await expect(page.locator(".ridelog")).toHaveCount(1);
  await expect(page.locator(".ridelog .badge")).toHaveText(["480"]);
  await expect(page.locator(".month strong .ux-sr")).toHaveText(/^[\d.]+$/);
  await noOverflow(page); await accessible(page);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await noOverflow(page);

  await page.evaluate(() => Object.defineProperty(navigator, "canShare", { value: undefined }));
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, "ייצוא לקובץ").click()]);
  expect(file.suggestedFilename()).toBe("kibi-rides.csv");

  await button(page, "מחיקת כל היומן").click();
  await expect(button(page, "ביטול")).toBeFocused();
  await accessible(page);
  await button(page, "ביטול").click();
  await expect(page.locator(".ridelog")).toHaveCount(1);
  await button(page, "מחיקת כל היומן").click();
  await button(page, "מחיקת הכול").click();
  await expect(page.locator(".ridelog")).toHaveCount(0);
  await expect(page.getByText("היומן ריק")).toBeVisible();
  await page.reload();
  await button(page, "יומן נסיעות").click();
  await expect(page.getByText("היומן ריק")).toBeVisible();
});

test("the rider is told before each stop to get off at", async ({ page, context }) => {
  await page.goto("/");
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  await page.locator(".trips button", { hasText: "57" }).click();   // a bus and then a train
  const names = await page.locator(".steps small", { hasText: "יורדים ב" }).allInnerTexts();
  const box = page.locator(".getoff");
  await button(page, "התראה לפני הירידה").click();
  await expect(box).toContainText("נודיע לפני הירידה");
  await expect(box).toContainText("בקו ישר");
  await expect(box.getByRole("alert")).toBeEmpty();
  await noOverflow(page); await accessible(page);

  const trip = await page.evaluate(async () => (await (await fetch("/api/plan?from=32.0765,34.776&to=31.784,35.206")).json()).trips.find((t: { transfers: number }) => t.transfers === 1));
  const rides = trip.legs.filter((l: { mode: string }) => l.mode !== "WALK");
  const at = (p: { lat: number; lon: number }) => context.setGeolocation({ latitude: p.lat, longitude: p.lon });
  await at(rides[0].to);
  await expect(box.getByRole("alert")).toContainText(rides[0].to.name);
  expect(names[0]).toContain(rides[0].to.name);
  await page.locator(".sheet").evaluate((e) => e.scrollTo(0, 9999));
  await expect(box).toBeInViewport({ ratio: 1 });   // the alert stays in sight
  await accessible(page);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await noOverflow(page);
  await button(page, "ירדתי").click();
  await expect(box.getByRole("alert")).toBeEmpty();
  await expect(box).toContainText(rides[1].to.name);
  await page.locator(".sheet header").getByRole("button", { name: "חזרה" }).click();   // it goes on along other screens
  await at(rides[1].to);
  await expect(box.getByRole("alert")).toContainText(rides[1].to.name);
  await button(page, "ירדתי").click();
  await expect(box).toContainText("הנסיעה הסתיימה");
  await button(page, "סגירה").click();
  await expect(box).toHaveCount(0);
});

test("a reminder to leave is set, shown as a notification, and cancelled", async ({ page, context }) => {
  await context.grantPermissions(["geolocation", "notifications"]);
  // The browser's push service and Vercel's queue are outside this computer, so both are played here.
  await page.addInitScript(() => {
    let live = false;
    const address = { endpoint: "https://fcm.googleapis.com/fcm/send/test", unsubscribe: async () => { live = false; return true; } };
    PushManager.prototype.subscribe = async () => { live = true; return address as unknown as PushSubscription; };
    PushManager.prototype.getSubscription = async () => (live ? address as unknown as PushSubscription : null);
    Notification.requestPermission = async () => "granted";
  });
  const sent: { address: string; at: number }[] = [];
  let broken = true;
  await page.route("**/api/remind", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { key: "BA" } });
    if (broken) return route.fulfill({ status: 502, json: {} });
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true } });
  });
  // The mock's trips leave in 2 minutes, which is too soon for a reminder.
  await page.route("**/api/plan?*", async (route) => {
    const text = await (await route.fetch()).text();
    await route.fulfill({ contentType: "application/json", body: text.replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, (t) => new Date(Date.parse(t) + 36e5).toISOString()) });
  });
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  await page.locator(".trips button", { hasText: "1:11" }).click();
  await button(page, "10 דק׳ לפני").click();
  await expect(page.getByText("לא הצלחנו לקבוע תזכורת")).toBeVisible();
  await noOverflow(page); await accessible(page);
  broken = false;
  await button(page, "10 דק׳ לפני").click();
  await expect(page.locator(".getoff")).toContainText("תזכורת ב־");
  expect(Object.keys(sent[0]).sort()).toEqual(["address", "at"]);   // nothing about the trip
  const minutes = (sent[0].at - Date.now()) / 60000;
  expect(minutes).toBeGreaterThan(50); expect(minutes).toBeLessThan(53);

  // The signal arrives, as it would from the push service.
  const cdp = await context.newCDPSession(page);
  const id = new Promise<string>((done) => cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => { const r = e.registrations.find((x) => x.scopeURL.includes("localhost")); if (r) done(r.registrationId); }));
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(page.url()).origin, registrationId: await id, data: "" });
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.title} | ${n.body}`));
  await expect.poll(shown).toHaveLength(1);
  expect((await shown())[0]).toMatch(/^יוצאים בעוד 6\d דקות \| יציאה ב־\d\d:\d\d לפי הלוח אל תחנה מרכזית ירושלים\. אוטובוס 480 ב־/);

  await page.reload();
  await expect(page.locator(".getoff")).toContainText("אוטובוס 480");   // on the home screen
  await noOverflow(page); await accessible(page);
  await button(page, "ביטול התזכורת").click();
  await expect(page.locator(".getoff")).toHaveCount(0);
  await page.reload();
  await expect(button(page, "נו, לאן?")).toBeVisible();
  await expect(page.locator(".getoff")).toHaveCount(0);
});

test("the server refuses reminders that it cannot or should not keep", async ({ request }) => {
  expect((await request.get("/api/remind")).status()).toBe(200);
  const at = Date.now() + 6e5, address = "https://fcm.googleapis.com/fcm/send/x", same = { "sec-fetch-site": "same-origin" };
  expect((await request.post("/api/remind", { data: { address, at } })).status()).toBe(403);
  expect((await request.post("/api/remind", { data: { address: "https://example.com/", at }, headers: same })).status()).toBe(400);
  expect((await request.post("/api/remind", { data: { address, at: 5 }, headers: same })).status()).toBe(400);
});

test("without a connection the app and the favourites open, and say that times are missing", async ({ page, context }) => {
  await page.goto("/");
  await openStop(page);
  await button(page, "מועדפים: קו 5").click();
  // Wait until the worker has kept the page and the files of the map.
  await expect.poll(() => page.evaluate(async () => {
    const c = await caches.open("kibi-app-1");
    const kept = (await c.keys()).map((r) => r.url);
    return performance.getEntriesByType("resource").map((r) => r.name).filter((n) => n.includes("/_next/static/") && !kept.includes(n)).length + (kept.length ? 0 : 1);
  })).toBe(0);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("status").first()).toContainText("אין חיבור לרשת");
  await expect(page.locator(".favline")).toContainText("אין זמנים כרגע");
  await page.locator(".favs button").click();
  await expect(page.getByText("אין חיבור לרשת, ולכן אין זמנים.")).toBeVisible();
  await accessible(page);
  await context.setOffline(false);
  await expect(page.locator(".board .dep")).toHaveCount(4);
  await expect(page.getByRole("status").first()).not.toContainText("אין חיבור לרשת");
});

test("the panel works with the keyboard, with large text and in the dark", async ({ page }) => {
  await page.goto("/");
  await expect(buses(page)).toHaveCount(5);
  await button(page, "תשלום").focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "תשלום על הנסיעה" });
  await expect(dialog).toBeVisible();
  await accessible(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(button(page, "תשלום")).toBeFocused();

  await page.locator(".nearby summary").focus();
  await page.keyboard.press("Enter");
  await page.locator(".nearby button").first().focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".board .dep")).toHaveCount(4);
  await expect(page.locator("h1")).toBeFocused();

  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await noOverflow(page);
  await button(page, "חזרה").click();
  await noOverflow(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await accessible(page);
  await pickDestination(page);
  await button(page, "הצגת מסלולים").click();
  await expect(page.locator(".trips button")).toHaveCount(2);
  await noOverflow(page); await accessible(page);
});

test("every source on the status page works", async ({ page }) => {
  await page.goto("/status");
  await expect(page.locator(".status li", { hasText: "תקין" })).toHaveCount(3);
  // The mock has only 5 vehicles, which is few for central Tel Aviv.
  await expect(page.locator(".status li", { hasText: "לבדיקה" })).toContainText("5 כלי רכב");
  await noOverflow(page);
});

test.describe("on a computer, without location", () => {
  test.use({ viewport: { width: 1200, height: 760 }, hasTouch: false, permissions: [] });
  test("the map shows 5 vehicles", async ({ page }) => {
    await page.goto("/");
    await expect(buses(page)).toHaveCount(5);
    await noOverflow(page);
  });
});

test("the search starts from the rider's location, and the button types places", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".where .typed")).toHaveText("דיזנגוף", { timeout: 5000 });
  await expect(page.locator(".where .typed")).toHaveText("עבודה", { timeout: 8000 });
  await button(page, "נו, לאן?").click();
  const from = page.getByLabel("מאיפה", { exact: true });
  await expect(from).toHaveValue("המיקום שלי");
  await expect(button(page, "ניקוי מאיפה")).toHaveCount(0);
  // Emptying the field is not a choice, so the location comes back.
  await from.fill(""); await from.blur();
  await expect(from).toHaveValue("המיקום שלי");
  await from.fill("תחנה מרכזית");
  await page.locator(".found button").first().click();
  await expect(from).toHaveValue("תחנה מרכזית ירושלים");
  await button(page, "ניקוי מאיפה").click();
  await expect(from).toHaveValue("המיקום שלי");
  await noOverflow(page); await accessible(page);
});

test("without a location the start is empty, and has to be chosen", async ({ page, context }) => {
  await context.clearPermissions();
  await page.goto("/");
  await button(page, "נו, לאן?").click();
  await expect(page.getByLabel("מאיפה", { exact: true })).toHaveValue("");
});

test("estimated times are shown as a range, with their own label", async ({ page }) => {
  const inMinutes = (m: number) => new Date(Date.now() + m * 60000).toISOString();
  await page.route("**/api/estimates?*", async (route) => {
    const stop = new URL(route.request().url()).searchParams.get("stop")!;
    const [five] = await (await page.request.get(`/api/departures?stop=${stop}`)).json();
    await route.fulfill({ json: [{ ...five, time: inMinutes(6), estimate: { from: inMinutes(-9), latest: inMinutes(13) } },
      { ...five, id: "late", tripId: "late", line: "62", scheduled: inMinutes(-8), time: inMinutes(0), estimate: { from: inMinutes(-9), latest: inMinutes(4) } }] });
  });
  await page.goto("/");
  await openStop(page);
  await expect(page.locator(".board li.guess")).toHaveCount(2);
  await expect(page.locator(".board li").first()).toContainText(/62.*הערכה, בלוח.*עד 4 דק׳/);
  await expect(page.locator(".board li.guess").nth(1)).toContainText(/6–13 דק׳/);
  await expect(page.locator(".board .cube.guess b")).toHaveText(["0–4", "6–13"]);
  await expect(page.locator(".board .cube:not(.guess) b").first()).toHaveText(/^\d+$/);
  await expect(page.locator(".board .cube b").first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");   // not the look of a bus on the map
  await noOverflow(page); await accessible(page);
  await button(page, "שמירה").click();
  await button(page, "חזרה").click();
  await expect(page.locator(".ruler b.guess")).toHaveCount(2);
  await expect(page.locator(".next .cube").first().locator("b")).toHaveText("0–4");
  await expect(page.locator(".favs .key")).toContainText("מקווקו: הערכה");
  await noOverflow(page); await accessible(page);
});

test("Kibi smiles in light mode, is grumpy in dark mode, and switches between them", async ({ page }) => {
  await page.goto("/");
  const kibi = page.locator(".tools .kibi-switch"), html = page.locator("html");
  const smiles = async (yes: boolean) => {
    await expect(html).toHaveAttribute("data-theme", yes ? "light" : "dark");
    await expect(kibi.locator(".day")).toBeVisible({ visible: yes }); await expect(kibi.locator(".night")).toBeVisible({ visible: !yes });
  };
  // Until Kibi is tapped, the phone decides.
  await smiles(true);
  await page.emulateMedia({ colorScheme: "dark" }); await smiles(false);
  await page.emulateMedia({ colorScheme: "light" }); await smiles(true);
  await kibi.click();
  await smiles(false);
  await expect(kibi).toHaveAccessibleName("קיבי: מעבר למצב בהיר");
  await expect(page.locator("meta[name=theme-color]").first()).toHaveAttribute("content", "#0c1a1b");
  await noOverflow(page); await accessible(page);
  await page.reload();
  await smiles(false);
  // Back to what the phone has: from now on it decides again.
  await page.locator(".hello .kibi-switch").click();
  await smiles(true);
  await page.emulateMedia({ colorScheme: "dark" }); await smiles(false);
});
