// scripts/mcp-confirm-page-verify.ts
//
// Isolated regression + visual check for the MCP approval confirm page (lib/mcp/http/confirm-page.ts)
// after the canonical-auth-styling pass. Renders EVERY approval state from SYNTHETIC fixtures (no DB, no
// native fixtures, never 22 Elm Grove), asserts the presentation invariants, and screenshots the required
// states (pending / approved / executed) at desktop + mobile + narrow-embedded widths in light AND dark.
//
// Run: npm run mcp:confirm-page-verify   (screenshots → scratchpad; set SHOT_DIR to override)
//
// SCRIPTS_REGISTRY: dev tooling for the Connected-Intelligence approval-UI pass. Delete when the confirm
// page gains a Playwright visual-regression spec in e2e/. Author: Connected Intelligence. Date: 2026-12-01.

process.env.VERCEL_ENV ??= "preview"; // show the STAGING pill in the renders

import fs from "node:fs";
import path from "node:path";

async function main(): Promise<void> {
  const { reviewPage, outcomePage, loginPage, terminalOutcomePage, invalidLinkPage } = await import("@/lib/mcp/http/confirm-page");
  type ApprovalRecord = import("@/lib/mcp/http/confirm-page").ApprovalRecord;
  type Session = import("@/lib/mcp/http/confirm-page").Session;

  const say = (s: string) => process.stdout.write(s + "\n");
  let fails = 0;
  const check = (label: string, ok: boolean, detail = "") => { say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`); if (!ok) fails++; };

  const sess: Session = { uid: "fx-user", name: "Emily Chen" };
  const expiresSoon = new Date(Date.now() + 14 * 60 * 1000 + 30 * 1000);
  const mk = (id: string, display: ApprovalRecord["display"]): ApprovalRecord => ({ id, actor_user_id: "fx-user", status: "proposed", display, expires_at: expiresSoon, confirmed_at: null });

  const milestone = mk("fx-ms", { kind: "milestone", propertyAddress: "12 Harbour View, Bristol, BS1 5TY", heading: "Confirm: Memorandum of sale received",
    rows: [{ label: "Step", value: "Memorandum of sale received" }, { label: "Side", value: "Seller" }, { label: "Change", value: "Mark complete" }],
    body: "Confirming this will:\n• mark this step's reminder complete and cancel its active chase\n• notify the seller (held on this test environment, nothing is actually sent)\n• show the step as complete on the client portal", bodyLabel: "What happens on confirmation" });
  const email = mk("fx-em", { kind: "email", propertyAddress: "12 Harbour View, Bristol, BS1 5TY", heading: "Send an update to the seller",
    rows: [{ label: "To", value: "the seller" }, { label: "From", value: "Emily Chen, Sales Progressor" }, { label: "Subject", value: "An update on your sale" }],
    body: "Hi Helen,\n\nA quick update: the buyer's searches are back and their solicitor is reviewing them. Nothing is needed from you right now; we'll be in touch as soon as there's more.\n\nBest wishes,\nEmily\nSales Progressor", bodyLabel: "Message" });
  const chain = mk("fx-ch", { kind: "chain_resolution", propertyAddress: "2 Decision Row, Teston, TN12 0AB", heading: "Resolve a held conflict: Searches ordered",
    rows: [{ label: "Chain step", value: "Searches ordered" }, { label: "Current position", value: "confirmed" }, { label: "Proposed position", value: "not confirmed" }],
    body: "Applies the correction, superseding the earlier message from the same source. The full decision history is preserved.", bodyLabel: "What happens on approval",
    evidence: [{ role: "Original (superseded)", from: "Teston Law (solicitor)", subject: "Searches ordered", receivedAt: "2026-11-20" }, { role: "Correction (applied)", from: "Teston Law (solicitor)", subject: "Searches delayed", receivedAt: "2026-11-22" }] });

  const pages: Record<string, string> = {
    "pending-milestone": reviewPage(milestone, sess),
    "pending-email": reviewPage(email, sess),
    "pending-chain": reviewPage(chain, sess),
    "login": loginPage("fx-ref"),
    "approved": terminalOutcomePage("approved"),
    "executed": terminalOutcomePage("executed"),
    "rejected": terminalOutcomePage("rejected"),
    "expired": terminalOutcomePage("expired"),
    "invalid": invalidLinkPage(),
    "identity": outcomePage("This request was made for a different account. Sign in as that person to review it.", false, { heading: "Different account", tone: "negative" }),
    "error": outcomePage("This link didn't check out. Reopen the approval from your conversation.", false, { heading: "Couldn't continue", tone: "negative" }),
  };

  say("\n=== Regression: canonical styling + minimal branding + provider-independent wording ===");
  const all = Object.values(pages).join("\n");
  // Branding removed: no coral strip, no prominent brand eyebrow, implicit via design language.
  check("no coral strip (.bar) on any state", !/class="bar"/.test(all));
  check("no prominent brand eyebrow (.brand 'The Sales Progressor') on any state", !/class="brand"/.test(all) && !/>The Sales Progressor</.test(all));
  // Provider-independent wording.
  check("no provider-specific 'Claude' wording anywhere", !/Claude/.test(all));
  check("terminal states use 'Return to your conversation to continue.'", /Return to your conversation to continue\./.test(pages.approved) && /Return to your conversation to continue\./.test(pages.executed));
  // Canonical auth design language reused (exact tokens from app/login).
  for (const [name, html] of Object.entries(pages)) {
    check(`${name}: canonical card radius 18px + entrance + reduced-motion + dark peer`, /border-radius:18px/.test(html) && /@keyframes enter/.test(html) && /prefers-reduced-motion:reduce/.test(html) && /prefers-color-scheme:dark/.test(html));
    check(`${name}: reuses the auth background (fade-in)`, /auth-bg-desktop\.png/.test(html) && /bgfade/.test(html));
  }
  // Pending review: action is the heading; identity discreet; all info + security preserved; countdown; actions.
  check("pending(milestone): action heading is primary", /<h1>Confirm: Memorandum of sale received<\/h1>/.test(pages["pending-milestone"]));
  check("pending: discreet signed-in identity retained", /Signed in as Emily Chen/.test(pages["pending-milestone"]));
  check("pending: approve + reject both present and clear", /name="decision" value="approve"/.test(pages["pending-milestone"]) && /name="decision" value="reject"/.test(pages["pending-milestone"]));
  check("pending: approve/execute distinction preserved (provider-independent)", /You are <b>approving<\/b>/.test(pages["pending-milestone"]) && /carries out exactly this, once/.test(pages["pending-milestone"]));
  check("pending: live expiry countdown present (canonical countdown presentation)", /class="exp" data-exp="\d+"/.test(pages["pending-milestone"]) && /Expires in/.test(pages["pending-milestone"]));
  check("pending: staging pill shown in non-production", /class="staging"/.test(pages["pending-milestone"]));
  // Email approval: canonical communication presentation (sender + message + signature).
  check("email: canonical email presentation (sender header + message body)", /class="email"/.test(pages["pending-email"]) && /class="efrom"/.test(pages["pending-email"]) && /From <b>Emily Chen, Sales Progressor<\/b>/.test(pages["pending-email"]) && /Best wishes,\nEmily/.test(pages["pending-email"]));
  check("email: From not duplicated in the facts table", !/<span class="k">From<\/span>/.test(pages["pending-email"]));
  // Evidence-backed approval: both emails inspectable.
  check("chain: evidence preserved + inspectable (both emails, sender, subject, received)", /Evidence/.test(pages["pending-chain"]) && /Original \(superseded\)/.test(pages["pending-chain"]) && /Correction \(applied\)/.test(pages["pending-chain"]) && /Teston Law \(solicitor\)/.test(pages["pending-chain"]) && /received 2026-11-22/.test(pages["pending-chain"]));
  // Terminal states minimal + correct headings; approved must NOT imply execution.
  check("approved: heading 'Action approved', does NOT imply execution", /Action approved/.test(pages.approved) && /can now carry it out/.test(pages.approved) && !/has been carried out/.test(pages.approved) && !/executed/.test(pages.approved));
  check("executed: distinct 'Already completed' (carried out)", /Already completed/.test(pages.executed) && /already been carried out/.test(pages.executed));
  check("rejected: 'Action rejected'", /Action rejected/.test(pages.rejected));
  check("expired: 'Approval expired'", /Approval expired/.test(pages.expired));
  check("terminal states are minimal (no approve/reject form)", !/name="decision"/.test(pages.approved) && !/name="decision"/.test(pages.executed) && !/name="decision"/.test(pages.rejected));
  check("negative states carry a status treatment", /state-negative/.test(pages.identity) && /state-negative/.test(pages.error));
  check("login(auth-required): provider-independent, same visual system", /An action is waiting for your approval/.test(pages.login) && /border-radius:18px/.test(pages.login) && !/Claude/.test(pages.login));

  // ── Screenshots (best-effort; regression above never depends on a browser) ──
  const SHOT_DIR = process.env.SHOT_DIR || path.join(process.env.TEMP || ".", "mcp-confirm-shots");
  try {
    const { chromium } = await import("playwright");
    const work = fs.mkdtempSync(path.join(process.env.TEMP || ".", "confirm-render-"));
    for (const png of ["auth-bg-desktop.png", "auth-bg-tablet.png", "auth-bg-mobile.png"]) {
      const src = path.join(process.cwd(), "public", png);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(work, png));
    }
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    const widths = [{ k: "desktop", w: 1280, h: 860 }, { k: "mobile", w: 390, h: 844 }, { k: "narrow", w: 360, h: 720 }];
    const shotStates = ["pending-milestone", "pending-email", "pending-chain", "approved", "executed"];
    const browser = await chromium.launch();
    let n = 0;
    for (const scheme of ["light", "dark"] as const) {
      const ctx = await browser.newContext({ colorScheme: scheme, deviceScaleFactor: 2 });
      for (const state of shotStates) {
        // Relative bg path so file:// resolves the copied asset.
        const htmlFile = path.join(work, `${state}.html`);
        fs.writeFileSync(htmlFile, pages[state].replace(/url\(\/auth-bg-/g, "url(auth-bg-"));
        for (const vp of widths) {
          // Full desktop shot for context; mobile/narrow only for pending (the layout that must reflow).
          if (vp.k !== "desktop" && !state.startsWith("pending")) continue;
          const page = await ctx.newPage();
          await page.setViewportSize({ width: vp.w, height: vp.h });
          await page.goto("file://" + htmlFile.replace(/\\/g, "/"));
          await page.waitForTimeout(700); // let the entrance animation settle
          const out = path.join(SHOT_DIR, `${state}.${scheme}.${vp.k}.png`);
          await page.screenshot({ path: out });
          n++;
          await page.close();
        }
      }
      await ctx.close();
    }
    await browser.close();
    say(`\n  ${n} screenshots written to ${SHOT_DIR}`);
  } catch (e) {
    say(`\n  (screenshots skipped: ${(e as Error).message})`);
  }

  say(`\n${fails === 0 ? "ALL CONFIRM-PAGE CHECKS PASSED" : `${fails} CHECK(S) FAILED`}`);
  process.exit(fails === 0 ? 0 : 1);
}

main().catch((err) => { process.stderr.write(`confirm-page-verify fatal: ${(err as Error).stack ?? err}\n`); process.exit(1); });
