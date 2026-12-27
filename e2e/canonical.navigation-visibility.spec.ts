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
      import { CookieConsentBanner } from "./components/analytics/CookieConsentBanner";
      import { WelcomeProvider } from "./components/welcome/WelcomeProvider";
      import { FeedbackWidget } from "./components/feedback/FeedbackWidget";
      import { FgAccount } from "./components/layout/futureglass/FgAccount";
      import { FgWorkspace } from "./components/layout/futureglass/FgWorkspace";
      import { SearchLauncher } from "./components/layout/futureglass/SearchLauncher";
      import { FutureGlassTopBar, TopBarRefreshButton, TopBarActionButton } from "./components/layout/futureglass/FutureGlassTopBar";
      import { AgentBell } from "./components/layout/AgentBell";
      window.fetch = async () => ({ok:true, json:async()=>({count:window.didRead ? 0 : 4, items:[]})});
      function Example() {
        const [feedback, showFeedback] = useState(false);
        const {navOpen: expanded, railProps, setNavOpen: setExpanded} = useRailDrawer();
        React.useEffect(() => setExpanded(true), []);
        const [mode, setMode] = useState<"all" | "mine">("all");
        return <div className="fgsh-root" data-appearance="futureglass" data-fg-rail={expanded ? "expanded" : "collapsed"}>
          <div className="fgsh-topbar-wrap">
            <FutureGlassTopBar navOpen={expanded} onOpenNav={() => setExpanded(true)}
              crumbs={[{label:"Sales",href:"#sales"},{label:"A long property address with a postcode"}]}
              centerSlot={feedback && <button className="sfb-pill" onClick={() => showFeedback(false)}>Updates saved</button>}
              refreshControl={<TopBarRefreshButton onRefresh={() => showFeedback(true)} />}
              rightControls={<><AgentBell initialClearedAt="2026-01-01T00:00:00Z" triggerClassName="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh"/><TopBarActionButton label="New sale" Icon={Plus} onAction={() => {}} /></>} />
          </div>
          <aside className="fgsh-rail" {...railProps} data-open={expanded}>
            <FutureGlassRail main={Array.from({length: 24}, (_,i) => ({href: "#page-" + i, label: "Page " + i, Icon: Plus}))} secondary={[]} resolveContext={href => href === "#page-3" ? {title:"Page 3",groups:[{items:[{id:"sample",href:"#details",label:"Details"}]}]} : null} pathname="/agent/hub"
              expanded={expanded} onToggleExpanded={() => setExpanded(!expanded)}
              workspaceSlot={<FgWorkspace role="director" firmName="A very long name for an agency in London" />}
              helpSlot={<FeedbackWidget navigation={{labelled:expanded,onOpen:()=>setExpanded(false)}} />}
              accountSlot={<FgAccount onDismissRail={()=>setExpanded(false)} role="director" userName="Test account" userImage={null} session={{user:{firmName:"Example"}}} expanded={expanded}/>}
              searchSlot={<SearchLauncher onOpen={() => {}}/>}
              ctas={[{ href: "#new", label: "New sale", Icon: Plus, active: false }]}
              visibilitySlot={labelled => <FutureGlassVisibilitySelector labelled={labelled} mode={mode} onChange={setMode} />} />
          </aside>
          <RailBackdrop open={expanded} onClose={() => setExpanded(false)} />
          <main className="agent-main-content fgsh-main">Workspace</main>
        </div>;
      }
      createRoot(document.getElementById("fixture")!).render(<CookieConsentBanner><WelcomeProvider initial={null} enabled><Example /></WelcomeProvider></CookieConsentBanner>);
    ` },
    bundle: true, write: false, outfile: "navigation-fixture.js", platform: "browser", jsx: "automatic",
    plugins: [{ name: "fixture-imports", setup(context) {
      context.onResolve({ filter: /^@\/(components\/(icons\/ph|ui\/(Pill|LinkArrow))|app\/actions\/agent-preferences)$/ }, () => ({path:"bellMocks",namespace:"fixture"}));
      context.onLoad({filter:/^bellMocks$/,namespace:"fixture"},()=>({contents:'export const Pill=()=>null, Bell=()=>null, LinkArrow=()=>null, markAgentBellReadAction=async()=>{if(window.failRead)throw Error();window.didRead=true;return {clearedAt:new Date().toISOString()}};'}));
      context.onResolve({ filter: /^(@\/lib\/(analytics\/consent|agent\/use-portal-theme)|next\/navigation|next-auth\/react|@\/components\/(brand\/BrandMark|ui\/SheetHeader|agent\/AgentToaster|icons\/lu))$/ }, () => ({path:"shellMocks",namespace:"fixture"}));
      context.onLoad({filter:/^shellMocks$/,namespace:"fixture"},()=>({contents:'export const usePathname=()=>"/agent/hub", getConsent=()=>({decided:true,analytics:false}), setConsent=()=>{}, usePortalTheme=()=>({theme:"light"}), useAgentToastCount=()=>0, HelpCircle=()=>null, SheetBandHeader=()=>null, SHEET_BAND_STYLE={}, useRouter = () => ({ push() {} }), signOut = () => {}, BrandMark = () => null;'}));
      // Next supplies server action proxies and serves public assets. Keep the
      // real Help drawer, replay entry and cookie controls in this browser build.
      context.onResolve({ filter: /^\/(auth-bg-mobile|welcome\/night)\.png$/ }, args => ({ path: args.path, external: true }));
      context.onResolve({ filter: /^@\/app\/(agent\/help\/actions|actions\/welcome-(journey|examples))$/ }, () => ({path:"helpActions",namespace:"fixture"}));
      context.onLoad({ filter:/^helpActions$/, namespace:"fixture" }, () => ({
        contents:'export const loadHelp=async()=>[], helpSignal=async()=>{}, beginSupport=async()=>null, loadWelcome=async()=>null, checkpointWelcome=async()=>false, welcomeAddresses=async()=>[], welcomePreview=async()=>null, welcomeTest=async()=>false;'
      }));
      context.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "fixture" }));
      context.onLoad({ filter: /^link$/, namespace: "fixture" }, () => ({ loader: "jsx", resolveDir: process.cwd(),
        contents: 'export default function Link({ prefetch, children, ...props }) { return <a {...props}>{children}</a>; }' }));
    } }],
    define: { "process.env.NODE_ENV": '"production"' },
  });
  script = bundle.outputFiles.find((file) => file.path.endsWith(".js"))!.text;
  css = ["app/globals.css", "app/agent/styles/themes.css", "app/agent/styles/agent-system.css",
    "components/layout/futureglass/shell-feedback.css", "components/ui/scroll-fade.css", "components/futureglass/action-glass.css", "app/dev/futureglass/futureglass.css", "app/agent/styles/shell-futureglass.css"].map((path) => readFileSync(path, "utf8")).join("\n");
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
  const order = await rail.evaluate((node) => Array.from(node.querySelectorAll("button, a, [role=radio]")).map((el) => el.matches(".fgsh-launcher") ? el.getAttribute("aria-label") : el.textContent?.trim()).filter(Boolean));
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

test("desktop rail opens explicitly and feathers only hidden content", async ({ page }, info) => {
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
  await expect(rail.locator(".fgsh-hint")).toHaveText("Page 6");
  await expect(rail).toHaveCSS("width", "78px");
  await expect(page.locator(".fgsh-scrim")).toBeHidden();
  expect((await row.boundingBox())!.y).toBeCloseTo(y);
  await page.keyboard.press("Escape");
  await expect(rail.locator(".fgsh-hint")).toHaveCount(0);
  await rail.getByLabel("Expand navigation").click();
  await page.mouse.move(500, 350);
  await expect(rail).toHaveAttribute("data-open", "true");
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

test("workspace and account actions sit above the drawer and close one layer at a time", async ({ page }) => {
  await open(page, false, 1280);
  const rail = page.locator(".fgsh-rail");
  for (const [trigger, destination] of [["Workspace menu", "Workspace settings"], ["Account menu", "Sign out"]]) {
    const button = page.getByRole("button", {name:trigger});
    await button.focus();
    await page.keyboard.press("Enter");
    const item = page.getByRole("menuitem", {name:destination});
    await item.click({ trial:true });
    await page.keyboard.press("Escape");
    await expect(item).toBeHidden();
    await expect(button).toBeFocused();
    await expect(rail).toHaveAttribute("data-open","true");
  }
  await page.keyboard.press("Escape");
  await expect(rail).toHaveAttribute("data-open","false");
});

test("sections open by chevron or deliberate hover and support the keyboard", async ({page}) => {
  await open(page, true, 1280);
  await page.getByLabel("Expand Page 3 sections").click();
  await page.mouse.move(600,300);
  const details = page.getByRole("link",{name:"Details"});
  await expect(details).toBeVisible();
  await page.getByLabel("Collapse navigation").click();
  const link = page.getByRole("link",{name:"Page 3",exact:true});
  await link.hover();
  await expect(details).toBeVisible();
  await details.hover();
  await page.keyboard.press("Escape");
  await expect(details).toBeHidden();
  await link.press("ArrowRight");
  await expect(details).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(link).toBeFocused();
});

test("feedback fits between controls or takes their place, then restores the title", async ({page}) => {
  await open(page,false,1440);
  await page.getByLabel("Collapse navigation").click();
  for (const width of [1440,1024,820,390,320]) {
    await page.setViewportSize({width,height:750});
    const title=page.locator(".fgsh-tbx-crumb");
    await expect(title).toBeVisible();
    await page.getByRole("button",{name:"Refresh data"}).click();
    const pill=page.locator(".sfb-pill");
    await expect(pill).toBeVisible();
    if(width <=390) await expect(title).toBeHidden();
    const rect = (await pill.boundingBox())!;
    expect(rect.x).toBeGreaterThan(0);
    expect(rect.x+rect.width).toBeLessThan(width);
    await pill.click();
    await expect(title).toBeVisible();
  }
});

test("mobile menus stay reachable and the hidden drawer cannot take focus", async ({page}) => {
  await open(page,true,375);
  await page.getByLabel("Account menu").click();
  await page.getByRole("menuitem",{name:"Sign out"}).click({trial:true});
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.locator(".fgsh-rail")).toHaveAttribute("inert","");
  const toggle = page.getByRole("button",{name:"Open navigation"});
  await toggle.press("Enter");
  await expect(page.getByLabel("Sales Progressor home")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Workspace menu")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
});

test("bell restores unread updates on failure and keeps glass until closed", async ({page}) => {
  await open(page,false,320);
  await page.locator(".fgsh-scrim").click({position:{x:310,y:100}});
  const bell=page.getByRole("button",{name:"Updates",exact:true});
  await expect(bell).toHaveAttribute("aria-description","4 unread updates");
  await page.evaluate(() => { Object.assign(window, { failRead: true }); });
  await bell.click();
  await page.mouse.move(10,500);
  await expect(bell).toHaveAttribute("aria-expanded","true");
  await expect.poll(()=>bell.evaluate(el=>getComputedStyle(el,"::before").opacity)).toBe("1");
  await expect(bell).toHaveAttribute("aria-description","4 unread updates");
  const panel=(await page.locator(".fgsh-updates-panel").boundingBox())!;
  expect(panel.width).toBeLessThan(320);
  await page.keyboard.press("Escape");
  await expect(bell).toBeFocused();
  await page.evaluate(() => { Object.assign(window, { failRead: false }); });
  await bell.click();
  await expect(bell).not.toHaveAttribute("aria-description","4 unread updates");
});

test("rail identity, help and cookie settings replace the floating controls", async ({page}) => {
  await open(page, true, 1300);
  const account = page.getByRole("button", {name:"Account menu"});
  await expect(account.locator('[data-avatar-role="agent"]')).toHaveText("TA");
  await expect(page.locator(".feedback-trigger-wrap")).toHaveCount(0);
  await expect(page.locator('[data-face="chip"]')).toHaveCount(0);
  await account.click();
  await page.getByRole("menuitem", {name:"Cookie settings"}).click();
  await expect(page.getByText("Manage cookies").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name:"Help & feedback"}).click();
  await page.getByRole("button", {name:"Replay welcome"}).click();
  await expect(page.getByText("The welcome is no longer available for this account.")).toBeVisible();
  await expect(page.getByText("Report an issue").first()).toBeVisible();
  await page.getByRole("button", {name:"Cookie settings",exact:true}).click();
  await expect(page.getByText("Manage cookies").first()).toBeVisible();
});
