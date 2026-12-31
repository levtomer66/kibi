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
  await button(page, "לאן נוסעים?").click();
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
  await expect(page.locator(".board button")).toHaveCount(4);
  await expect(page.locator(".board li", { hasText: "בת ים" })).toContainText("בוטל");
  await noOverflow(page);

  await button(page, "☆ שמירה").click();
  await expect(button(page, "★ שמורה")).toBeVisible();

  await page.locator(".board button").first().click();
  await expect(button(page, "במפה: רק קו 5 (2)")).toBeVisible();
  await expect(buses(page)).toHaveCount(2);
  await noOverflow(page);

  await page.reload();
  await expect(page.locator(".rows li")).toHaveCount(1);
  await page.locator(".rows button", { hasText: STOP.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: STOP.name })).toBeVisible();
});

test("a search gives 2 results, a trip opens, and the saved home survives a reload", async ({ page }) => {
  await page.goto("/");
  await pickDestination(page);
  await button(page, "שמירה כבית").click();
  await button(page, "הצגת מסלולים").click();
  await expect(page.locator(".trips button")).toHaveCount(2);
  await noOverflow(page);

  await page.locator(".trips button").first().click();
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

  await button(page, "לאן נוסעים?").click();
  await page.getByLabel("לאן", { exact: true }).fill("תחנה מרכזית");
  await expect(page.locator(".found")).toHaveText("החיפוש לא זמין כרגע. כדאי לנסות שוב.");

  await page.goto("/status");
  await expect(page.locator(".status li", { hasText: "תקלה" })).toHaveCount(4);
  await noOverflow(page);
});

test("an outage while planning or at a stop is explained", async ({ page, request }) => {
  await page.goto("/");
  await openStop(page);
  await button(page, "☆ שמירה").click();
  await button(page, "חזרה").click();
  await pickDestination(page);
  await request.get(`${MOCK}/down?v=1`);
  await button(page, "הצגת מסלולים").click();
  await expect(page.getByText("תכנון הנסיעה לא זמין כרגע. כדאי לנסות שוב בעוד רגע.")).toBeVisible();

  await button(page, "חזרה").click();
  await page.locator(".rows button", { hasText: STOP.name }).click();
  await expect(page.getByText("זמני התחנה לא זמינים כרגע. מנסים שוב כל חצי דקה.")).toBeVisible();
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
