import { expect, test, type Page } from "@playwright/test";
import { buildSync } from "esbuild";

const bundle = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    loader: "tsx",
    contents: `
    import { createRoot } from "react-dom/client";
    import { AgentInstallPrompt } from "./components/agent/AgentInstallPrompt";
    import { HomeScreenReview } from "./app/dev/sheets/_components/HomeScreenReview";
    const root = createRoot(document.getElementById("root"));
    window.review = props=>root.render(<HomeScreenReview key={JSON.stringify(props)} {...props}/>);
    window.mount = props=>root.render(<AgentInstallPrompt id="demo" vapidPublicKey="AQID" {...props}/>);
  `,
  },
  write: false,
  bundle: true,
  jsx: "automatic",
  outfile: "demo.js",
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY": "undefined" },
  external: ["/portal-icon", "/app-icon.png"],
}).outputFiles;
async function mount(page: Page, props: Record<string, unknown>) {
  await page.evaluate((p) => (window as any).mount(p), props);
  await page.waitForTimeout(120);
}
test.beforeEach(async ({ page }) => {
  await page.route("https://fixture.invalid/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<meta name="viewport" content="width=device-width,initial-scale=1"><div id="root"></div>',
    }),
  );
  await page.goto("https://fixture.invalid/");
  await page.addStyleTag({ content: bundle.find((f) => f.path.endsWith(".css"))!.text });
  await page.addScriptTag({ content: bundle.find((f) => f.path.endsWith(".js"))!.text });
});
const client = {
  token: "demo-token",
  file: { addressShort: "8 Harbour View", saleWord: "sale", photoUrl: "/broken" },
  signals: { returning: true },
};
test("a desktop visit and welcome screen never consume the invitation", async ({ page }) => {
  await page.evaluate(() => Object.defineProperty(navigator, "userAgent", { value: "iPhone" }));
  await mount(page, client);
  await page.waitForTimeout(1650);
  await mount(page, { ...client, welcomePending: true });
  await page.setViewportSize({ width: 375, height: 680 });
  await page.waitForTimeout(1650);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  // The real portal keeps the edit drawer mounted while closed.
  await page.evaluate(() =>
    document.body.insertAdjacentHTML(
      "beforeend",
      '<div id="drawer"><div aria-modal="true" role="dialog">Edit</div></div>',
    ),
  );
  await mount(page, client);
  await page.waitForTimeout(1800);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.locator("#drawer").evaluate((el) => el.setAttribute("aria-hidden", "true"));
  await expect(page.locator("svg.ai-photo")).toBeVisible();
  await page.getByText("Not now").click();
  await page.evaluate(() => window.dispatchEvent(new Event("portal:home-settings")));
  await page.getByText("Show me how").click();
  for (let i = 0; i < 3; i++) await page.locator("dialog .ai-next").click();
  await expect(page.locator("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("home:v3:file:demo:installed"))).toBeNull();
});
test("staff wait for a successful action and a confirmed install before alerts", async ({ page }) => {
  await page.evaluate(() => {
    Object.defineProperties(window, {
      PushManager: { value: {} },
      Notification: { value: { permission: "default", requestPermission: async () => "denied" } },
    });
  });
  await mount(page, {});
  await page.evaluate(() =>
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt"), {
        prompt: async () => {},
        userChoice: Promise.resolve({ outcome: "accepted" }),
      }),
    ),
  );
  await page.waitForTimeout(3400);
  await expect(page.locator(".ai-launch")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("agent:work-saved")));
  await page.locator(".ai-launch").click();
  await expect(page.locator(".ai-invite")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("home:v3:staff:demo:installed"))).toBeNull();
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await page.getByText("Turn on alerts").click();
  await expect(page.getByText("Notifications are off")).toBeVisible();
});
test("Android demo and alerts work in a compact dark reduced-motion view", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  await mount(page, { ...client, preview: "android" });
  await page.locator(".ai-next").click();
  await page.locator("dialog .ai-press").click();
  await mount(page, { ...client, preview: "android", simulatePush: true });
  await page.getByText("Turn on alerts").click();
  await expect(page.getByText("Notifications are on")).toBeVisible();
  expect(await page.locator(".ai-move").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("Canonical exposes staff and client invitations, both guides and every alert outcome", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const review = async (client: boolean, alerts: boolean, state: string) =>
    page.evaluate((p) => (window as any).review(p), { client, alerts, state });
  for (const client of [false, true]) {
    for (const state of ["ios", "android"]) {
      await review(client, false, state);
      await page.locator(client ? ".ai-next" : ".ai-launch").click();
      if (state === "ios") {
        for (let i = 0; i < 3; i++) await page.locator("dialog .ai-next").click();
      } else await page.locator("dialog .ai-press").click();
      await page.getByText("Replay").click();
      await expect(page.locator(".ai-invite:visible")).toHaveCount(1);
    }
    for (const [state, text] of Object.entries({
      idle: "Turn on alerts",
      asking: "Setting up…",
      enabled: "Notifications are on",
      denied: "Notifications are off",
      offline: "Notifications aren’t available",
      error: "Try again",
    })) {
      await review(client, true, state);
      await expect(page.locator(".ai-copy")).toContainText(text);
    }
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.locator(".ai-copy")).toContainText("Notifications are on");
  }
  for (const [state, text] of Object.entries({
    unavailable: "Open this page",
    confirmed: "Your new home",
    fresh: "Catch the next update",
    returning: "Exchange is getting close",
  })) {
    await review(true, false, state);
    await expect(page.locator(".ai-copy")).toContainText(text);
  }
  await review(true, true, "returning");
  await page.getByText("Seller", { exact: true }).click();
  await page.getByText("Illustration", { exact: true }).click();
  await expect(page.locator(".ai-copy")).toContainText("Exchange is getting close");
  await expect(page.locator(".ai-notice")).toContainText("your sale");
  await expect(page.locator("svg.ai-photo")).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});
