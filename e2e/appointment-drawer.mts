// Optional companion to appointments-db.mts. Runs real shared drawers against
// the same disposable DB, using Playwright bindings in place of Next transport.
import { build } from "esbuild";
import { chromium, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";
import { readDirect, type DirectTarget } from "../lib/services/appointments/direct";
import { changeDirect } from "../lib/services/appointments/direct-change";
import { clientAction } from "../lib/services/appointments/client";

export async function exerciseDrawers(
  client: PrismaClient,
  session: Session,
  target: DirectTarget,
  invitation?: string,
) {
  const bundle = await build({
    stdin: {
      resolveDir: process.cwd(),
      loader: "tsx",
      contents: `
      import {useEffect} from 'react';
      import {createRoot} from 'react-dom/client';
      import {ShellFeedbackProvider} from '@/components/layout/futureglass/shell-feedback';
      import {useDirectBooking} from '@/components/appointments/DirectBooking';
      import {AppointmentContactAction} from '@/components/appointments/Appointment';
      import {BookingJourney} from '@/components/appointments/BookingJourney';
      function Sale(){
        const {open,drawer}=useDirectBooking();
        return <><button onClick={()=>open(window.initial.target,'Test sale','intro')}>Introduction</button>
          <AppointmentContactAction call={window.initial.call} onOpen={()=>open(window.initial.target,'Test sale')}/>{drawer}</>
      }
      function BookingRoute() {
        // The router installs its history listener in a parent effect. A
        // child-only replaceState during mount misses this listener.
        useEffect(() => {
          const original = history.replaceState;
          history.replaceState = function (...args) {
            original.apply(history, args);
            window.routeUrl = location.href;
          };
          return () => { history.replaceState = original; };
        }, []);
        return <BookingJourney/>;
      }
      const root = createRoot(document.getElementById('fixture'));
      window.renderPortal = view => root.render(<ShellFeedbackProvider>
        {view && <BookingJourney portal="test-portal" initial={view}/>}
      </ShellFeedbackProvider>);
      root.render(<ShellFeedbackProvider>{window.booking?<BookingRoute/>:<Sale/>}</ShellFeedbackProvider>);
    `,
    },
    platform: "browser",
    bundle: true,
    write: false,
    outfile: "appointment.js",
    jsx: "automatic",
    define: { "process.env": "{}", "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
    loader: { ".css": "empty", ".module.css": "local-css" },
    plugins: [
      {
        name: "isolated",
        setup(ctx) {
          ctx.onResolve(
            { filter: /^(next\/(navigation|image|link)|@\/app\/actions\/|.*\/app\/actions\/)/ },
            (args) => ({ path: args.path, namespace: "local" }),
          );
          ctx.onLoad({ filter: /.*/, namespace: "local" }, ({ path }) => {
            const code =
              path === "next/navigation"
                ? 'const r={refresh(){},push(){},prefetch(){}};export const useRouter=()=>r,useSearchParams=()=>new URLSearchParams(),usePathname=()=>"/",useParams=()=>({})'
                : path === "next/image"
                  ? "export default function Picture(){return null}"
                  : path === "next/link"
                    ? "export default function Link({children}){return children}"
                    : path === "@/app/actions/appointment-client"
                      ? "export const manageBooking=window.manage;"
                      : path === "@/app/actions/appointments"
                        ? 'export const openAppointment=window.read,changeSaleAppointment=window.save,bookDuringIntroduction=window.book,changeDiaryAppointment=window.save,inviteBoth=window.save,setPersonalReminder=window.save,appointmentLink=()=>{throw Error("No external requests")}'
                        : path === "@/app/actions/intro-call" || path === "@/app/actions/welcome-call-script"
                          ? 'const sample=require("@/app/dev/canonical/appointments/fixtures.js").introFixture("Vendor");module.exports={...sample.actions,getIntroCallDataAction:async(id,c)=>({...sample.info,transactionId:id,vendor:{...sample.info.vendor,id:c}})}'
                          : 'module.exports=new Proxy({},{get:()=>async()=>{throw Error("Unavailable in fixture")}})';
            return { contents: code, resolveDir: process.cwd() };
          });
        },
      },
    ],
  });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(25000);
  const css = [
    "app/globals.css",
    "components/futureglass/hub.css",
    "components/appointments/client.css",
    "app/agent/styles/themes.css",
    "app/agent/styles/agent-system.css",
    "app/agent/styles/shell-futureglass.css",
    "components/futureglass/futureglass.css",
    "app/agent/styles/glass-drawer.css",
    "components/layout/futureglass/shell-feedback.css",
    "components/ui/DateField.css",
  ]
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const check = async () => readDirect(client, session, target);
  try {
    await page.route("**/*", (route) =>
      route.request().isNavigationRequest()
        ? route.fulfill({
            contentType: "text/html",
            body: '<!doctype html><html data-appearance="futureglass" data-theme="light"><body><main id="fixture" class="agent-shell-root" data-appearance="futureglass"></main></body></html>',
          })
        : route.abort(),
    );
    await page.exposeFunction("read", async () => ({ value: await check() }));
    for (const name of ["book", "save"])
      await page.exposeFunction(name, async (request) => {
        const result = await changeDirect(
          client,
          session,
          name === "book" ? "introduction" : "sale",
          request,
        );
        return { value: { replay: result.receipt.replay, captured: !!result.captured } };
      });
    const sampleCode = "x".repeat(43);
    const bookingPath = "https://drawer.invalid/portal/appointments";
    const snapshots: import("../lib/services/appointments/client").ClientView[] = [];
    let returns = 0;
    await page.goto(invitation ? bookingPath + "#" + sampleCode : "https://drawer.invalid/");
    if (invitation) {
      let token = invitation;
      await page.setViewportSize({ width: 390, height: 844 });
      await page.exposeFunction("manage", async (input, fragment?: string) => {
        if (input.action === "read" && !input.forAppointment) {
          expect(fragment).toBe(sampleCode);
          expect(await page.evaluate(() => Reflect.get(window, "routeUrl"))).toBe(bookingPath);
        }
        expect(page.url()).toBe(bookingPath);
        const { management, ...result } = await clientAction(client, { kind: "link", token }, input);
        if (input.forAppointment) {
          expect(fragment).toBeUndefined();
          expect(result.view?.reference).toBe(input.forAppointment);
          returns++;
          return result;
        }
        if (result.view) snapshots.push(result.view);
        if (management) token = management;
        // Reproduce the initial URL being restored on a cookie-setting response.
        await page.evaluate((code) => history.replaceState(null, "", "#" + code), sampleCode);
        return result;
      });
      await page.evaluate(() => {
        Object.assign(window, { booking: true, routeUrl: location.href });
        document.getElementById("fixture")!.className = "portal-scope";
      });
    }
    await page.evaluate((v) => Object.assign(window, { initial: v }) && true, await check());
    await page.addStyleTag({
      content: css + "\n" + bundle.outputFiles.find((f) => f.path.endsWith(".css"))?.text,
    });
    await page.addScriptTag({ content: bundle.outputFiles.find((f) => f.path.endsWith(".js"))!.text });
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const click = (name: string) => button(name).click();
    const select = async () => {
      await page.locator('[role="group"] button[aria-pressed]').first().click();
      await page.locator('input[type="url"]').fill("https://zoom.us/j/00000000000");
      await expect(button("Confirm time")).toBeEnabled();
    };
    const shot = async (name: string) => {
      if (process.env.APPOINTMENT_SHOTS)
        await page.screenshot({ path: process.env.APPOINTMENT_SHOTS + "/" + name + ".png" });
    };
    if (invitation) {
      const choose = async () => {
        await page.locator(".slots button").first().click();
        await expect(page).toHaveURL(bookingPath);
        await page.getByRole("button", { name: /Continue with/ }).click();
      };
      await choose();
      await page.getByRole("textbox").fill("Check survey date");
      await click("Confirm booking");
      await expect(button("Reschedule")).toBeVisible();
      await expect(page).toHaveURL(bookingPath);
      await expect(page.locator(".bookingChanges")).toHaveCSS("display", "flex");
      await expect(page.locator(".hw-cal-face")).toHaveCSS("flex-direction", "column");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await shot("client-confirmed");
      await page.evaluate(() => {
        document.dispatchEvent(new Event("visibilitychange"));
        window.dispatchEvent(new Event("focus"));
      });
      await expect.poll(() => returns).toBe(1);
      await expect(button("Reschedule")).toBeVisible();
      await click("Reschedule");
      await choose();
      await expect(page.getByRole("textbox")).toHaveValue("Check survey date");
      await click("Confirm new time");
      await expect(page.getByRole("heading", { name: "Call rescheduled" })).toBeVisible();
      await expect(page).toHaveURL(bookingPath);
      await click("Cancel booking");
      await click("Yes, cancel my call");
      await expect(button("Book again")).toBeVisible();
      await expect(page).toHaveURL(bookingPath);
      expect((await check()).call.status).toBe("Cancelled");
      await click("Book again");
      await expect(page.locator(".slots button").first()).toBeVisible();
      expect((await check()).call.status).toBe("Awaiting booking");
      // Simulate PortalAutoRefresh delivering successive server props to
      // the same mounted card, without a full reload or a second appointment.
      const portal = (view: (typeof snapshots)[number] | null) =>
        page.evaluate((v) => Reflect.get(window, "renderPortal")(v), view);
      const [invited, booked, moved] = snapshots;
      await portal(invited);
      await expect(button("Choose a time")).toBeVisible();
      await portal(booked);
      const card = page.locator(".appointment-portal .callRow").first();
      await expect(card).toContainText(booked.slot!.time);
      await portal(moved);
      await expect(card).toContainText(moved.slot!.time);
      await expect(button("Manage")).toBeVisible();
      await shot("portal-moved");
      await click("Manage");
      await page.getByRole("button", { name: "Reschedule" }).click();
      await choose();
      await page.getByRole("textbox").fill("Keep this pending question");
      await portal({ ...moved, revision: "x".repeat(64) });
      await expect(page.getByRole("textbox")).toHaveValue("Keep this pending question");
      await portal(null);
      await expect(card).toHaveCount(0);
      expect(returns).toBe(1);
      expect(errors).toEqual([]);
      return;
    }
    await click("Introduction");
    const text = page.getByPlaceholder(/Jot down/);
    await text.fill("Keep this draft");
    await click("Book now");
    await select();
    await expect(button("Confirm time")).toBeInViewport({ ratio: 1 });
    await shot("intro");
    await click("Cancel");
    await expect(text).toHaveValue("Keep this draft");
    expect((await check()).call.status).toBe("Not invited");
    await click("Book now");
    await select();
    await click("Confirm time");
    await expect(page.locator("[data-intro-appointment]")).toContainText("Booked");
    await expect(text).toHaveValue("Keep this draft");
    await shot("booked");
    await page.keyboard.press("Escape");
    await expect(text).toHaveCount(0);
    const video = page.getByRole("button", { name: /Arrange video call/ });
    await video.click();
    await click("Reschedule");
    await select();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(button("Confirm time")).toBeInViewport();
    await shot("move");
    await click("Confirm time");
    await expect(button("Confirm time")).toHaveCount(0);
    await video.click();
    await click("More actions");
    await click("Cancel appointment");
    await click("Confirm cancellation");
    await expect(button("Confirm cancellation")).toHaveCount(0);
    expect((await check()).call.status).toBe("Cancelled");
    expect(errors).toEqual([]);
  } catch (e) {
    await page.screenshot({ path: "../sim-drawer-error.png" });
    console.log("Browser errors", errors.slice(0, 3));
    throw e;
  } finally {
    await browser.close();
  }
}
