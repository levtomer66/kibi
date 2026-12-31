import { generateKeyPairSync } from "node:crypto";
import { defineConfig } from "@playwright/test";

// Not the everyday ports, so a walkthrough can run next to `npm run dev`.
const appPort = process.env.APP_PORT ?? "3111", mockPort = process.env.MOCK_PORT ?? "4011";
const app = `http://localhost:${appPort}`, mock = `http://localhost:${mockPort}`;
process.env.MOCK_URL = mock;   // read by the tests

// A key made for this run only. Nothing is sent with it.
const PUSH_KEY = JSON.stringify(generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ format: "jwk" }));
const start = `npm run start -- -p ${appPort}`;

export default defineConfig({
  testDir: "tests",
  testMatch: "walkthrough.spec.ts",
  workers: 1,   // the outage test switches the shared mock off
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["github"], ["html", { open: "never" }]] : "list",
  // The map is drawn without a graphics card, which is slow on a busy computer.
  timeout: 120000,
  expect: { timeout: 30000 },
  use: {
    baseURL: app,
    // Google Chrome is used locally. CI installs Playwright's own Chromium. Its name is given because the
    // default there is a smaller browser, which cannot show notifications.
    channel: process.env.CI ? "chromium" : "chrome",
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] },
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    locale: "he-IL",
    timezoneId: "Asia/Jerusalem",
    geolocation: { latitude: 32.0765, longitude: 34.776 },
    permissions: ["geolocation"],
    screenshot: "on",
    trace: "retain-on-failure",
  },
  webServer: [
    { command: "node tests/mock-server.mjs", url: `${mock}/style`, env: { MOCK_PORT: mockPort }, reuseExistingServer: false },
    {
      // CI has just built the app in its own step. Locally, build again so the test never runs on old code.
      command: process.env.CI ? start : `npm run build && ${start}`,
      url: `${app}/status`, timeout: 180000, reuseExistingServer: false,
      env: { TRANSITOUS_URL: mock, OPENBUS_URL: mock, CONTACT: "walkthrough", PUSH_KEY, NEXT_PUBLIC_MAP_STYLE: "https://tiles.openfreemap.org/styles/bright" },
    },
  ],
});
