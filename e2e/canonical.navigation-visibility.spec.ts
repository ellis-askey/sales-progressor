import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { readFileSync } from "node:fs";

let script: string;
let css: string;
test.beforeAll(async ({}, testInfo) => {
  testInfo.setTimeout(240_000);
  const bundle = await build({
    stdin: { resolveDir: process.cwd(), loader: "tsx", contents: `
      import React, { useState } from "react";
      import { createRoot } from "react-dom/client";
      import { Plus } from "@phosphor-icons/react";
      import { FutureGlassRail, useRailDrawer, RailBackdrop } from "./components/layout/futureglass/FutureGlassRail";
      import { FutureGlassVisibilitySelector } from "./components/layout/futureglass/FutureGlassVisibilitySelector";
      function Example() {
        const {navOpen: expanded, preview, railProps, setNavOpen: setExpanded} = useRailDrawer();
        React.useEffect(() => setExpanded(true), []);
        const [mode, setMode] = useState<"all" | "mine">("all");
        return <div className="fgsh-root" data-appearance="futureglass" data-fg-rail={expanded ? "expanded" : "collapsed"}>
          <aside className="fgsh-rail" {...railProps} data-open={expanded}>
            <FutureGlassRail preview={preview} main={Array.from({length: 24}, (_,i) => ({href: "#page-" + i, label: "Page " + i, Icon: Plus}))} secondary={[]} resolveContext={() => null} pathname="/agent/hub"
              expanded={expanded} onToggleExpanded={() => setExpanded(!expanded)}
              searchSlot={<button className="agent-search-trigger" type="button">Search</button>}
              ctas={[{ href: "#new", label: "New sale", Icon: Plus, active: false }]}
              visibilitySlot={labelled => <FutureGlassVisibilitySelector labelled={labelled} mode={mode} onChange={setMode} />} />
          </aside>
          <RailBackdrop open={expanded} onClose={() => setExpanded(false)} />
          <main className="agent-main-content fgsh-main">Workspace</main>
        </div>;
      }
      createRoot(document.getElementById("fixture")!).render(<Example />);
    ` },
    bundle: true, write: false, outfile: "navigation-fixture.js", platform: "browser", jsx: "automatic",
    plugins: [{ name: "fixture-imports", setup(context) {
      context.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "fixture" }));
      context.onLoad({ filter: /^link$/, namespace: "fixture" }, () => ({ loader: "jsx", resolveDir: process.cwd(),
        contents: 'export default function Link({ prefetch, children, ...props }) { return <a {...props}>{children}</a>; }' }));
      context.onResolve({ filter: /^@phosphor-icons\/react$/ }, () => ({ path: "icons", namespace: "fixture" }));
      context.onLoad({ filter: /^icons$/, namespace: "fixture" }, () => ({
        resolveDir: process.cwd(),
        contents: ("Gauge Tray ChatCircleDots CalendarCheck CheckSquare BellSimple Envelope FolderOpen LinkSimple ChartBar Buildings Handshake Target GearSix CalendarBlank ClockCounterClockwise Warning ChartLineUp Stack PlayCircle CheckCircle XCircle ListChecks Plus PaperPlaneTilt SidebarSimple CaretRight MagnifyingGlass User Users CreditCard UsersThree Bell EnvelopeSimple Lock DeviceMobile PlugsConnected Phone ArrowsLeftRight")
          .split(" ").map((name) => `export { ${name} } from "@phosphor-icons/react/dist/csr/${name}";`).join("\n"),
      }));
    } }],
    define: { "process.env.NODE_ENV": '"production"' },
  });
  script = bundle.outputFiles.find((file) => file.path.endsWith(".js"))!.text;
  css = ["app/globals.css", "app/agent/styles/themes.css", "app/agent/styles/agent-system.css",
    "components/ui/scroll-fade.css", "app/dev/futureglass/futureglass.css", "app/agent/styles/shell-futureglass.css"].map((path) => readFileSync(path, "utf8")).join("\n");
  css += bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";
});

async function open(page: Page, dark: boolean, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: dark ? "dark" : "light" });
  await page.setContent(`<html data-appearance="futureglass" data-theme="${dark ? "dark" : "light"}"><body><div id="fixture"></div></body></html>`);
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: script });
}

test("expanded, collapsed and mobile navigation share one sales scope", async ({ page }) => {
  await open(page, false, 1280);
  const rail = page.locator(".fgsh-rail");
  const options = page.getByRole("radiogroup", { name: "Sales visibility" });
  const all = options.getByRole("radio", { name: "All sales" });
  const mine = options.getByRole("radio", { name: "My sales" });
  await expect(all).toHaveAttribute("aria-checked", "true");
  await expect(rail).toHaveCSS("width", "246px");
  const order = await rail.evaluate((node) => Array.from(node.querySelectorAll("button, a, [role=radio]")).map((el) => el.textContent?.trim()).filter(Boolean));
  expect(order.filter((label) => ["Search", "All sales", "My sales", "New sale"].includes(label ?? "")))
    .toEqual(["Search", "All sales", "My sales", "New sale"]);
  for (const width of [1024, 1440, 1600]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator(".fgsh-main")).toHaveCSS("margin-left", "98px");
  }
  await all.focus();
  await page.keyboard.press("ArrowRight");
  await expect(mine).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Collapse navigation" }).click();
  await expect(rail).toHaveCSS("width", "78px");
  await expect(page.locator(".fgsh-main")).toHaveCSS("margin-left", "98px");
  const trigger = page.getByRole("button", { name: "Sales visibility: My sales" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(mine).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(options).toHaveCount(0);
  await trigger.click();
  await all.click();
  await expect(page.getByRole("button", { name: "Sales visibility: All sales" })).toBeFocused();
  await page.getByRole("button", { name: "Expand navigation" }).click();
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(all).toBeVisible();
  await expect(all).toHaveAttribute("aria-checked", "true");
  await expect(rail).toHaveCSS("width", "246px");
});

test("dark mobile drawer exposes the expanded selector to touch", async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true });
  try {
    const page = await context.newPage();
    await open(page, true, 375);
    const mine = page.getByRole("radio", { name: "My sales" });
    await mine.tap();
    await expect(mine).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("button", { name: /Sales visibility:/ })).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test("desktop rail previews in place and feathers only hidden content", async ({ page }, info) => {
  await open(page, false, 1280);
  const rail = page.locator(".fgsh-rail");
  const body = rail.locator(".fgsh-rail-body");
  await rail.getByLabel("Collapse navigation").click();
  await expect(rail).toHaveCSS("width", "78px");
  const controls = await rail.locator(".fgsh-collapse, .fgsh-rail-search-icon, .fgsh-scope-trigger, .fgsh-cta-rail, .fgsh-nav .fgsh-item").evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().y));
  for (let i = 1; i < 6; i++) expect(controls[i] - controls[i-1]).toBeCloseTo(46, 0);
  const depth = (edge: string) => body.evaluate((el, side) => parseFloat(el.style.getPropertyValue("--fade-" + side)), edge);
  expect(await depth("top")).toBe(0);
  expect(await depth("bottom")).toBe(24);
  await body.evaluate(el => { el.scrollTop = 10; });
  await expect.poll(() => depth("top")).toBe(6);
  await body.evaluate(el => { el.scrollTop = 100; });
  await expect.poll(() => depth("top")).toBe(24);
  const row = rail.getByRole("link", { name: "Page 6", exact: true });
  const y = (await row.boundingBox())!.y;
  await rail.screenshot({ path: info.outputPath("collapsed.png") });
  await row.hover();
  await expect(rail).toHaveAttribute("data-hover-rail", "preview");
  await expect(rail).toHaveCSS("width", "246px");
  await expect(page.locator(".fgsh-scrim")).toBeVisible();
  expect((await row.boundingBox())!.y).toBeCloseTo(y, 0);
  await rail.screenshot({ path: info.outputPath("expanded.png") });
  await page.mouse.move(500, 350);
  await expect(rail).toHaveCSS("width", "78px");
  await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect.poll(() => depth("bottom")).toBe(0);
  await rail.locator(".fgsh-rail-search-icon").hover();
  await expect(rail).toHaveAttribute("data-hover-rail", "preview");
  await page.keyboard.press("Escape");
  await expect(rail).toHaveCSS("width", "78px");
  await rail.getByLabel("Expand navigation").click();
  await page.mouse.move(500, 350);
  await expect(rail).toHaveAttribute("data-hover-rail", "open");
  await page.mouse.click(500, 350);
  await expect(rail).toHaveCSS("width", "78px");
  await body.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(body).toHaveCSS("--fade-bottom", "0px");
  const start = await body.evaluate(el => {
    el.scrollTop = 0;
    el.dispatchEvent(new Event("scroll"));
    return parseFloat(getComputedStyle(el).getPropertyValue("--fade-bottom"));
  });
  expect(start).toBeLessThan(24);
  await expect(body).toHaveCSS("--fade-bottom", "24px");
});
