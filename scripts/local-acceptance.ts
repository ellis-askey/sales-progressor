// scripts/local-acceptance.ts
//
// LOCAL ACCEPTANCE ENVIRONMENT (Phase 3 §9 running-app regression base). A lightweight, reusable,
// DISPOSABLE isolated environment for exercising real application write-flows (the new-sale create
// especially) WITHOUT touching staging/production and WITHOUT any external side effect. Reuses the
// existing embedded-postgres tooling (lib/mcp/db/canonical-harness) + the fictitious seeds — no new
// infrastructure, no subscriptions, nothing persistent.
//
//   Run:  npm run local:acceptance
//
// What it guarantees, and VERIFIES before any mutation (fail-closed — aborts if any check fails):
//   • Isolated DB: a fresh embedded postgres on 127.0.0.1 (loopback). No prod/staging host anywhere.
//   • External side effects HARD-DISABLED in-process: no live SendGrid / Stripe / web-push / WhatsApp
//     credentials; MCP comms globally disabled; email redirected to a local sink. Verified + asserted.
//   • Ordinary application code paths run against it (the canonical create flow / services), with a
//     resolved actor standing in for the authenticated session.
//
// It also exposes a reusable OUTCOME-CAPTURE reader (captureSaleOutcome) used for the before/after
// comparison of the createSaleFlow extraction and future regression.
//
// SCRIPTS_REGISTRY: dev tooling for Connected-Intelligence Phase 3 running-app regression. Reusable
// (not one-shot). Delete when a shared CI e2e harness supersedes it. Author: Connected Intelligence.
// Date: 2026-12-05.

// Safe in-process env BEFORE the module graph evaluates. These HARD-DISABLE external side effects and
// point auth at localhost; the real DB url is overwritten to the embedded instance once it boots.
process.env.NODE_ENV ??= "development";
process.env.NEXTAUTH_SECRET ??= "local-acceptance-only";
process.env.NEXTAUTH_URL ??= "http://localhost:3000";
// External side effects OFF (empty/sink). An empty SendGrid key + the dev redirect means no mail
// leaves; no Stripe/push/WhatsApp creds means those integrations no-op or throw-and-are-caught.
process.env.SENDGRID_API_KEY = "";
process.env.DEV_EMAIL_REDIRECT = "local-acceptance-sink@example.invalid";
process.env.STRIPE_SECRET_KEY = "";
process.env.STRIPE_WEBHOOK_SECRET = "";
process.env.VAPID_PRIVATE_KEY = "";
process.env.VAPID_PUBLIC_KEY = "";
process.env.WHATSAPP_ACCESS_TOKEN = "";
process.env.MCP_GLOBAL_DISABLE = "true"; // MCP suspended + delivery intercept forced
process.env.MCP_DELIVERY_MODE = "intercept";
// External progression-business feature ON so the outsourced create-for-client path is exercisable;
// billing COLLECTION stays OFF (default) so the £5-at-add is a DB record (no Stripe), exactly as in prod dark.
process.env.PROGRESSION_BUSINESSES_ENABLED = "true";
// A placeholder DB url so module-eval doesn't bind a real one; replaced with the embedded url below.
process.env.DATABASE_URL ??= "postgresql://synthetic:synthetic@127.0.0.1:5999/synthetic?schema=public";
process.env.DIRECT_URL ??= process.env.DATABASE_URL;

import type { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";

const say = (s: string) => process.stdout.write(s + "\n");
const PORT = Number(process.env.LOCAL_ACCEPTANCE_PORT ?? 5471);
const DIR = join(tmpdir(), "tsp-local-acceptance-" + randomUUID());

// ── Reusable outcome capture: the full persisted effect of a sale create ──
export interface SaleOutcome {
  id: string;
  ownership: { agencyId: string | null; agentUserId: string | null; assignedUserId: string | null; progressionBusinessId: string | null; serviceType: string | null };
  billing: { businessPerSaleChargedAt: string | null; freeOnExchange: boolean | null; heldPendingCardAt: string | null; pricingVersion: string | null };
  contacts: Array<{ name: string; roleType: string; isPrincipal: boolean; portalEligible: boolean; hasPortalToken: boolean }>;
  milestones: { total: number; completedCodes: string[] };
  reminders: { reminderLogs: number; chaseTasks: number };
  chain: { inChain: boolean; linkCount: number; stubCount: number };
  intendedComms: Array<{ type: string; subject: string | null; status: string | null; sentAt: string | null }>;
}

export async function captureSaleOutcome(db: PrismaClient, txId: string): Promise<SaleOutcome> {
  const t = await db.propertyTransaction.findUnique({
    where: { id: txId },
    select: {
      id: true, agencyId: true, agentUserId: true, assignedUserId: true, progressionBusinessId: true, serviceType: true,
      businessPerSaleChargedAt: true, freeOnExchange: true, heldPendingCardAt: true, pricingVersion: true,
      chainLinkId: true,
      contacts: { select: { name: true, roleType: true, isPrincipal: true, portalEligible: true, portalToken: true } },
    },
  });
  if (!t) throw new Error(`sale ${txId} not found`);
  const completions = await db.milestoneCompletion.findMany({ where: { transactionId: txId }, select: { state: true, milestoneDefinition: { select: { code: true } } } });
  const [reminderLogs, chaseTasks] = await Promise.all([
    db.reminderLog.count({ where: { transactionId: txId } }),
    db.chaseTask.count({ where: { transactionId: txId } }),
  ]);
  let linkCount = 0, stubCount = 0, inChain = false;
  if (t.chainLinkId) {
    inChain = true;
    const link = await db.chainLink.findUnique({ where: { id: t.chainLinkId }, select: { chainId: true } });
    if (link) {
      const links = await db.chainLink.findMany({ where: { chainId: link.chainId }, select: { transactionId: true } });
      linkCount = links.length;
      stubCount = links.filter((l) => l.transactionId === null).length;
    }
  }
  const comms = await db.outboundMessage.findMany({ where: { transactionId: txId }, select: { type: true, subject: true, status: true, sentAt: true }, orderBy: { createdAt: "asc" } });
  return {
    id: t.id,
    ownership: { agencyId: t.agencyId, agentUserId: t.agentUserId, assignedUserId: t.assignedUserId, progressionBusinessId: t.progressionBusinessId, serviceType: t.serviceType },
    billing: { businessPerSaleChargedAt: t.businessPerSaleChargedAt?.toISOString() ?? null, freeOnExchange: t.freeOnExchange, heldPendingCardAt: t.heldPendingCardAt?.toISOString() ?? null, pricingVersion: t.pricingVersion },
    contacts: t.contacts.map((c) => ({ name: c.name, roleType: c.roleType, isPrincipal: c.isPrincipal, portalEligible: c.portalEligible, hasPortalToken: !!c.portalToken })),
    milestones: { total: completions.length, completedCodes: completions.filter((c) => c.state === "complete").map((c) => c.milestoneDefinition.code).sort() },
    reminders: { reminderLogs, chaseTasks },
    chain: { inChain, linkCount, stubCount },
    intendedComms: comms.map((m) => ({ type: m.type, subject: m.subject, status: m.status, sentAt: m.sentAt?.toISOString() ?? null })),
  };
}

// Replay the draft history against isolated temporary tables. No real Command
// session or published article is used. Roll back even on an assertion failure.
async function verifyPilotDrafts(admin: import("pg").Client, check: (label: string, ok: boolean) => void) {
  const { readFileSync } = await import("node:fs");
  const migration = (name: string) => readFileSync(`prisma/migrations/${name}/migration.sql`, "utf8");
  const candidate = migration("20261230121000_help_mcp_pilot");
  const ids = [
    "help.w016", "help.w017", "help.w025", "help.w028", "help.w029", "help.w030", "help.w031",
    "help.w032", "help.w039", "help.w062", "help.w063", "help.w064", "help.w065", "help.w114",
  ];
  const count = async () => Number((await admin.query('SELECT COUNT(*) FROM "HelpRevision"')).rows[0].count);
  await admin.query("BEGIN");
  try {
    await admin.query(`
      CREATE TEMP TABLE "HelpRevision" (LIKE public."HelpRevision" INCLUDING ALL);
      CREATE TEMP TABLE "HelpRelease" (LIKE public."HelpRelease" INCLUDING ALL);
      SET LOCAL search_path TO pg_temp;
    `);
    // Replay only the initial data. The temporary tables already exist.
    const initial = migration("20261226093000_command_help_pilot");
    await admin.query(initial.slice(initial.indexOf('INSERT INTO "HelpRevision"')));
    for (const name of [
      "20261226095000_help_template_first_use",
      "20261226101500_command_help_library", "20261226110000_command_help_signed_checks",
      "20261226110500_command_help_key_collection", "20261226114500_help_centre_guidance",
      "20261226131500_help_entry_review", "20261226132000_help_topic_review", "20261226150500_help_support_review",
      "20261226154700_help_trigger_review", "20261226165500_help_staging_review", "20261227140000_help_welcome_journey",
      "20261227153500_help_welcome_polish", "20261228112000_help_sale_intake", "20261228115500_help_sale_drafts",
      "20261228133500_help_welcome_direction", "20261228160000_help_sale_review",
      "20261228165000_help_welcome_tests", "20261228173000_help_welcome_spacing_review",
    ]) await admin.query(migration(name));
    const original = await count();
    await admin.query("SAVEPOINT seeded");
    await admin.query(candidate);
    const latest = await admin.query(`SELECT DISTINCT ON (guide) guide,version,decision,actor,
      copy ?& ARRAY['title','answer','start','finish','retry'] AS complete,
      fingerprint ~ '^[a-f0-9]{64}$' AS evidence
      FROM "HelpRevision" WHERE guide=ANY($1) ORDER BY guide,version DESC`, [ids]);
    check("Help: fourteen complete private proposals on matching history",
      (await count()) === original + ids.length && latest.rows.length === ids.length &&
      latest.rows.every((r, i) => r.guide === ids[i] && r.version === [9, 9, 5, 5, 6, 2, 2, 3, 2, 3, 3, 2, 2, 1][i] &&
        r.decision === "draft" && r.actor === null && r.complete && r.evidence));
    await admin.query(candidate);
    check("Help: replay adds no duplicates or releases", (await count()) === original + ids.length &&
      (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const documentDrafts = migration("20261230141500_help_mcp_document");
    await admin.query(documentDrafts);
    await admin.query(documentDrafts);
    const updated = await admin.query(`SELECT guide,version,decision,actor,copy->>'finish' AS wording
      FROM "HelpRevision" WHERE (guide='help.w033' AND version=3) OR (guide='help.w114' AND version=2)
      ORDER BY guide`);
    check("Help: two private document proposals preserve upload and consent limits on replay",
      (await count()) === original + ids.length + 2 && updated.rows.length === 2 &&
      updated.rows.every(r => r.decision === "draft" && r.actor === null) &&
      updated.rows[0].wording.includes("3 MB") && updated.rows[1].wording.includes("approval works once") &&
      (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const handoverDrafts = migration("20261230142500_help_mcp_handover");
    await admin.query(handoverDrafts);
    await admin.query(handoverDrafts);
    const handovers = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-handover' AND ((guide='help.w030' AND version=3) OR
        (guide='help.w112' AND version=4) OR (guide='help.w114' AND version=3))`);
    check("Help: three private handover proposals and no publication", handovers.rows.length === 3 &&
      (await count()) === original + ids.length + 5 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const pendingDrafts = migration("20261230143500_help_mcp_pending_mail");
    await admin.query(pendingDrafts);
    await admin.query(pendingDrafts);
    const mail = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-pending-mail' AND ((guide='help.w068' AND version=3) OR
        (guide IN ('help.w113','mail.pending.move') AND version=2) OR (guide='help.w114' AND version=4))`);
    check("Help: four pending mail proposals and no publication", mail.rows.length === 4 &&
      (await count()) === original + ids.length + 9 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const careDrafts = migration("20261230144500_help_mcp_client_care");
    await admin.query(careDrafts);
    await admin.query(careDrafts);
    const care = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-client-care' AND ((guide IN ('help.w057','help.w058','help.w059','help.w060') AND version=2)
        OR (guide='help.w114' AND version=5))`);
    check("Help: five Client Care proposals and no publication", care.rows.length === 5 &&
      (await count()) === original + ids.length + 14 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const stickyDrafts = migration("20261230145500_help_mcp_file_stickies");
    await admin.query(stickyDrafts);
    await admin.query(stickyDrafts);
    const stickies = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-stickies' AND ((guide='help.w031' AND version=3) OR (guide='help.w114' AND version=6))`);
    check("Help: two sticky note proposals and no publication", stickies.rows.length === 2 &&
      (await count()) === original + ids.length + 16 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const accessDrafts = migration("20261230155200_help_mcp_file_access");
    await admin.query(accessDrafts);
    await admin.query(accessDrafts);
    const access = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-access' AND ((guide='help.w010' AND version=2) OR (guide='help.w114' AND version=7))`);
    check("Help: current file and approval permissions stay in private drafts", access.rows.length === 2 &&
      (await count()) === original + ids.length + 18 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const replacementDrafts = migration("20261230161000_help_mcp_replacement");
    await admin.query(replacementDrafts);
    await admin.query(replacementDrafts);
    const replacements = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-replacement' AND ((guide='help.w029' AND version=7) OR (guide='help.w114' AND version=8))`);
    check("Help: replacement approval and mail checks stay private", replacements.rows.length === 2 &&
      (await count()) === original + ids.length + 20 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const guidanceDrafts = migration("20261230162000_help_mcp_guidance");
    await admin.query(guidanceDrafts);
    await admin.query(guidanceDrafts);
    const guidance = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-guidance' AND ((guide='help.w029' AND version=8) OR (guide='help.w114' AND version=9)
        OR (guide='help.w015' AND version=3) OR (guide='help.w111' AND version=13))`);
    check("Help: historical rounds, guidance and updates remain private", guidance.rows.length === 4 &&
      (await count()) === original + ids.length + 24 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const checkDrafts = migration("20261230162500_help_mcp_file_checks");
    await admin.query(checkDrafts);
    await admin.query(checkDrafts);
    const guarded = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-checks' AND ((guide IN ('help.w010','help.w065') AND version=3)
        OR (guide IN ('help.w016','help.w017') AND version=10))`);
    check("Help: current file checks and outsourced client checks remain private", guarded.rows.length === 4 &&
      (await count()) === original + ids.length + 28 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const outcomeDrafts = migration("20261230181200_help_mcp_email_outcomes");
    await admin.query(outcomeDrafts);
    await admin.query(outcomeDrafts);
    const outcomes = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-email-outcomes' AND ((guide='help.w068' AND version=4) OR (guide='help.w070' AND version=3))`);
    check("Help: email outcomes are proposed once and remain private", outcomes.rows.length === 2 &&
      (await count()) === original + ids.length + 30 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const optionDrafts = migration("20261230183100_help_mcp_opt_ins");
    await admin.query(optionDrafts);
    await admin.query(optionDrafts);
    const newGuides = ["help.w077","help.w080","help.w083","help.w090","help.w096","help.w097","help.w100","help.w101","help.w105","help.w107","help.w108","help.w114"];
    const permissions = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-opt-ins' AND guide=ANY($1)`, [newGuides]);
    check("Help: opt-ins and account actions each have one private proposal", permissions.rows.length === newGuides.length &&
      (await count()) === original + ids.length + 42 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const timingDrafts = migration("20261230190300_help_mcp_chasing");
    await admin.query(timingDrafts);
    await admin.query(timingDrafts);
    const timings = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chasing' AND ((guide IN ('help.w089','help.w100') AND version=9) OR (guide='help.w059' AND version=3))`);
    check("Help: each reminder guide gets one private timing proposal", timings.rows.length === 3 &&
      (await count()) === original + ids.length + 45 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const alertDrafts = migration("20261230192500_help_mcp_alerts");
    await admin.query(alertDrafts);
    await admin.query(alertDrafts);
    const alerts = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-alerts' AND guide IN ('help.w083','help.w107') AND version=4`);
    check("Help: independent email and phone choices have one private draft per guide", alerts.rows.length === 2 &&
      (await count()) === original + ids.length + 47 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const scriptDrafts = migration("20261230193800_help_mcp_welcome_call");
    await admin.query(scriptDrafts);
    await admin.query(scriptDrafts);
    const scripts = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-welcome-call' AND ((guide='help.w030' AND version=4) OR
        (guide='help.w091' AND version=3) OR (guide='help.w114' AND version=11))`);
    check("Help: three private script proposals keep consent, personal and agency steps separate", scripts.rows.length === 3 &&
      (await count()) === original + ids.length + 50 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const hubDrafts = migration("20261230195000_help_mcp_hub_settings");
    await admin.query(hubDrafts);
    await admin.query(hubDrafts);
    const hub = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-hub-settings' AND ((guide='help.w014' AND version=2) OR
        (guide='help.w015' AND version=4) OR (guide='help.w114' AND version=12))`);
    check("Help: postcode access and product updates change just the three private drafts", hub.rows.length === 3 &&
      (await count()) === original + ids.length + 53 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const templateDrafts = migration("20261230200500_help_mcp_composer_templates");
    await admin.query(templateDrafts);
    await admin.query(templateDrafts);
    const templateHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-composer-templates' AND ((guide='help.w088' AND version=2) OR
        (guide='templates.share' AND version=3) OR (guide='help.w114' AND version=13))`);
    check("Help: reusable email template actions leave three private proposals", templateHelp.rows.length === 3 &&
      (await count()) === original + ids.length + 56 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const agencyDrafts = migration("20261230203300_help_mcp_client_agencies");
    await admin.query(agencyDrafts);
    await admin.query(agencyDrafts);
    const agencyHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-client-agencies' AND ((guide='help.w093' AND version=2) OR
        (guide IN ('help.w094','help.w095') AND version=3) OR (guide='help.w114' AND version=14))`);
    check("Help: owner access adds four private proposals only", agencyHelp.rows.length === 4 &&
      (await count()) === original + ids.length + 60 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const privateDrafts = migration("20261230205000_help_mcp_sale_drafts");
    await admin.query(privateDrafts);
    await admin.query(privateDrafts);
    const privateHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-sale-drafts' AND ((guide='help.w018' AND version=6) OR (guide='help.w114' AND version=15))`);
    check("Help: private New sale drafts only change two proposals", privateHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 62 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chatDrafts = migration("20261230210000_help_mcp_whatsapp_history");
    await admin.query(chatDrafts);
    await admin.query(chatDrafts);
    const chatHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-whatsapp-history' AND ((guide='help.w035' AND version=3) OR (guide='help.w114' AND version=16))`);
    check("Help: sale WhatsApp history only changes two proposals", chatHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 64 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const partnerDrafts = migration("20261230212000_help_mcp_preferred_partners");
    await admin.query(partnerDrafts);
    await admin.query(partnerDrafts);
    const partnerHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-preferred-partners' AND ((guide='help.w075' AND version=3) OR (guide='help.w114' AND version=17))`);
    check("Help: preferred partners add two private proposals only", partnerHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 66 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const senderDrafts = migration("20261230214500_help_mcp_sender_status");
    await admin.query(senderDrafts);
    await admin.query(senderDrafts);
    const senderHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-sender-status' AND ((guide='help.w087' AND version=2) OR (guide='help.w102' AND version=3) OR (guide='help.w114' AND version=18))`);
    check("Help: personal and business senders add three private proposals only", senderHelp.rows.length === 3 &&
      (await count()) === original + ids.length + 69 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const requestDrafts = migration("20261230220500_help_mcp_agency_requests");
    await admin.query(requestDrafts);
    await admin.query(requestDrafts);
    const requestHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-agency-requests' AND ((guide='help.w081' AND version=2) OR (guide='help.w086' AND version=2) OR (guide='help.w114' AND version=19))`);
    check("Help: agency requests add three private proposals only", requestHelp.rows.length === 3 &&
      (await count()) === original + ids.length + 72 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const bellDrafts = migration("20261230222500_help_mcp_bell");
    await admin.query(bellDrafts);
    await admin.query(bellDrafts);
    const bellHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-bell' AND ((guide='help.w013' AND version=2))`);
    check("Help: the bell adds one private clarification only", bellHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 73 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const importDrafts = migration("20261230223500_help_mcp_sale_import");
    await admin.query(importDrafts);
    await admin.query(importDrafts);
    const importHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-sale-import' AND guide='help.w020' AND version=3
      AND copy->>'start'='Choose Migrate a sale if it is available to your agency. Check for an existing file first. Choose Drop a memo of sale or Fill in manually.'`);
    check("Help: existing sale import adds one private proposal only", importHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 74 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const invoiceDrafts = migration("20261230224000_help_mcp_invoice_ledger");
    await admin.query(invoiceDrafts);
    await admin.query(invoiceDrafts);
    const invoiceHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-invoice-ledger' AND ((guide='help.w099' AND version=2) OR (guide='help.w114' AND version=20))`);
    check("Help: owner invoice access adds two private proposals only", invoiceHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 76 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const memoDrafts = migration("20261230230500_help_mcp_draft_memo");
    await admin.query(memoDrafts);
    await admin.query(memoDrafts);
    const memoHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-draft-memo' AND ((guide='help.w019' AND version=11) OR (guide='help.w114' AND version=21))`);
    check("Help: private draft memorandum access adds two private proposals only", memoHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 78 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const directoryDrafts = migration("20261230231100_help_mcp_directory_selections");
    await admin.query(directoryDrafts);
    await admin.query(directoryDrafts);
    const directoryHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-directory-choices' AND ((guide='help.w025' AND version=6) OR (guide='help.w074' AND version=2))`);
    check("Help: new directory choices add two private proposals only", directoryHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 80 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const paymentDrafts = migration("20261230232500_help_mcp_invoice_payment_record");
    await admin.query(paymentDrafts);
    await admin.query(paymentDrafts);
    const paymentHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-invoice-status' AND ((guide='help.w099' AND version=3))`);
    check("Help: payment records and completion reminders add one private proposal only", paymentHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 81 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const taskDrafts = migration("20261230235000_help_mcp_personal_tasks");
    await admin.query(taskDrafts);
    await admin.query(taskDrafts);
    const taskHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-personal-tasks' AND ((guide='help.w062' AND version=4) OR (guide='help.w064' AND version=3) OR (guide='help.w065' AND version=4) OR (guide='help.w114' AND version=22))`);
    check("Help: personal tasks add four private proposals only", taskHelp.rows.length === 4 &&
      (await count()) === original + ids.length + 85 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const dateDrafts = migration("20261231010500_help_mcp_planned_completion");
    await admin.query(dateDrafts);
    await admin.query(dateDrafts);
    const dateHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-planned-completion' AND ((guide='help.w041' AND version=7))`);
    check("Help: planned completion adds one private proposal only", dateHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 86 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const updatesFeedDrafts = migration("20261231014000_help_mcp_file_updates");
    await admin.query(updatesFeedDrafts);
    await admin.query(updatesFeedDrafts);
    const updatesFeedHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-updates' AND ((guide='help.w066' AND version=3))`);
    check("Help: file updates add one private proposal only", updatesFeedHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 87 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const mailViewDrafts = migration("20261231023000_help_mcp_mail_history");
    await admin.query(mailViewDrafts);
    await admin.query(mailViewDrafts);
    const mailViewHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-mail-history' AND ((guide='help.w068' AND version=5) OR (guide='help.w070' AND version=4))`);
    check("Help: Auto emails adds two private proposals only", mailViewHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 89 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const enquiryQueueDrafts = migration("20261231031000_help_mcp_enquiry_queue");
    await admin.query(enquiryQueueDrafts);
    await admin.query(enquiryQueueDrafts);
    const enquiryHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-enquiry-queue' AND guide='help.w054' AND version=3`);
    check("Help: Enquiries queue adds one private proposal only", enquiryHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 90 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const enquiryActionDrafts = migration("20261231034000_help_mcp_enquiry_actions");
    await admin.query(enquiryActionDrafts);
    await admin.query(enquiryActionDrafts);
    const enquiryActionHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-enquiry-actions' AND guide IN ('help.w055','help.w056') AND version=3`);
    check("Help: Enquiry actions add two private proposals only", enquiryActionHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 92 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const diaryDrafts = migration("20261231040000_help_mcp_completions");
    await admin.query(diaryDrafts);
    await admin.query(diaryDrafts);
    const diaryHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-completion-diary' AND guide='help.w043' AND version=2`);
    check("Help: Completion diary adds one private proposal only", diaryHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 93 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const searchDrafts = migration("20261231043000_help_mcp_sale_search");
    await admin.query(searchDrafts);
    await admin.query(searchDrafts);
    const searchHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-sale-search' AND guide='files.find' AND version=2`);
    check("Help: Sale search adds one private proposal only", searchHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 94 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);
    const pageDrafts = migration("20261231044500_help_mcp_page_shortcuts");
    await admin.query(pageDrafts);
    await admin.query(pageDrafts);
    const pageHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-page-shortcuts' AND ((guide='help.w009' AND version=3) OR (guide='help.w049' AND version=2))`);
    check("Help: Search and Reminders add two private proposals only", pageHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 96 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);
    const privacyDrafts = migration("20261231050000_help_current_file_alerts");
    await admin.query(privacyDrafts);
    await admin.query(privacyDrafts);
    const privateAlerts = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-alert-privacy' AND ((guide='help.w013' AND version=3) OR (guide='help.w066' AND version=4))`);
    check("Help: File visibility in the bell and Updates adds private proposals without publication", privateAlerts.rows.length === 2 &&
      (await count()) === original + ids.length + 98 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);
    const supportReadDrafts = migration("20261231094000_help_support_read");
    await admin.query(supportReadDrafts);
    await admin.query(supportReadDrafts);
    const supportReadHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-support-read' AND guide='help.w108' AND version=5`);
    check("Help: Shared Support read receipts add a single private proposal", supportReadHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 99 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const reminderDueDrafts = migration("20261231095200_help_mcp_reminder_due");
    await admin.query(reminderDueDrafts);
    await admin.query(reminderDueDrafts);
    const reminderDueHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-reminder-due' AND guide='help.w051' AND version=3`);
    check("Help: Reminder dates and selected snoozes add a single private proposal", reminderDueHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 100 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const timelineDrafts = migration("20261231100500_help_mcp_chase_timeline");
    await admin.query(timelineDrafts);
    await admin.query(timelineDrafts);
    const timelineHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chase-timeline' AND guide='help.w053' AND version=2`);
    check("Help: Chase timeline adds a single private proposal", timelineHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 101 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const propertyEditDrafts = migration("20261231101500_help_mcp_property_edits");
    await admin.query(propertyEditDrafts);
    await admin.query(propertyEditDrafts);
    const propertyEditHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-property-edits' AND guide IN ('help.w024','help.w026') AND version=5`);
    check("Help: Address and agent fee changes each add a private proposal", propertyEditHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 103 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const manualChaseDrafts = migration("20261231102300_help_manual_chase");
    await admin.query(manualChaseDrafts);
    await admin.query(manualChaseDrafts);
    const manualChaseHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-manual-chase' AND ((guide='help.w052' AND version=2) OR (guide='help.w053' AND version=3) OR (guide='help.w051' AND version=4))`);
    check("Help: Reminder counts, manual activity and timeline labels have private proposals", manualChaseHelp.rows.length === 3 &&
      (await count()) === original + ids.length + 106 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const completionDrafts = migration("20261231104200_help_reminder_completion");
    await admin.query(completionDrafts);
    await admin.query(completionDrafts);
    const completionHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-reminder-completion' AND ((guide='help.w050' AND version=2) OR (guide='help.w036' AND version=3))`);
    check("Help: guided reminder completion and step checks are private",
      completionHelp.rows.length === 2 && (await count()) === original + ids.length + 108 &&
      (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const careDetailsDraft = migration("20261231105500_help_care_details");
    await admin.query(careDetailsDraft);
    await admin.query(careDetailsDraft);
    const careDetailsHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-care-details' AND guide='help.w061' AND version=2`);
    check("Help: Client Care contact review is private", careDetailsHelp.rows.length === 1 &&
      (await count()) === original + ids.length + 109 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const wordingDraft = migration("20261231112100_help_review_wording");
    await admin.query(wordingDraft);
    await admin.query(wordingDraft);
    const wordingHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-trial-checks' AND ((guide='help.w053' AND version=4) OR (guide='help.w061' AND version=3))`);
    check("Help: team chase and unchanged contact labels stay private", wordingHelp.rows.length === 2 &&
      (await count()) === original + ids.length + 111 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainSetupDraft = migration("20261231114200_help_chain_setup");
    await admin.query(chainSetupDraft);
    await admin.query(chainSetupDraft);
    const chainSetupHelp = await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-setup' AND ((guide IN ('help.w045', 'help.w048') AND version=2) OR (guide='help.w046' AND version=3))`);
    check("Help: chain setup, invitation and recorded chase drafts stay private", chainSetupHelp.rows.length === 3 &&
      (await count()) === original + ids.length + 114 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const composedMailDraft = migration("20261231122300_help_composed_mail");
    await admin.query(composedMailDraft);
    await admin.query(composedMailDraft);
    check("Help: composed mail, reply and cancellation guidance stays private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-compose-mail' AND ((guide='help.w067' AND version=2) OR (guide='help.w031' AND version=4) OR (guide='help.w113' AND version=3))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 117 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const unfiledMailDraft = migration("20261231124500_help_unfiled_mail");
    await admin.query(unfiledMailDraft);
    await admin.query(unfiledMailDraft);
    check("Help: Needs filing and renewed consent drafts have no public release", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-unfiled-mail' AND ((guide='help.w072' AND version=3) OR (guide='help.w114' AND version=23))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 119 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const clientSettingsDraft = migration("20261231125500_help_file_settings");
    await admin.query(clientSettingsDraft);
    await admin.query(clientSettingsDraft);
    check("Help: file-level confirmation and portal date instructions stay private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-client-settings' AND ((guide='help.w071' AND version=2) OR (guide='help.w090' AND version=3))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 121 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const holdDetailsDraft = migration("20261231130500_help_hold_changes");
    await admin.query(holdDetailsDraft);
    await admin.query(holdDetailsDraft);
    check("Help: open hold corrections stay in a private draft", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-hold-details' AND ((guide='help.w028' AND version=6))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 122 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const linkedSalesDraft = migration("20261231132000_help_linked_sales");
    await admin.query(linkedSalesDraft);
    await admin.query(linkedSalesDraft);
    check("Help: linked sale reports and check-ins stay private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-linked-sales' AND ((guide='help.w022' AND version=2) OR (guide='help.w048' AND version=3))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 124 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const linkedPeopleDraft = migration("20261231133400_help_linked_people");
    await admin.query(linkedPeopleDraft);
    await admin.query(linkedPeopleDraft);
    check("Help: linked contact decisions remain private for file and chain editors", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-linked-people' AND ((guide='help.w025' AND version=7) OR (guide='help.w045' AND version=3))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 126 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const onwardMailDraft = migration("20261231134700_help_onward_mail");
    await admin.query(onwardMailDraft);
    await admin.query(onwardMailDraft);
    check("Help: reminders for linked moves stay private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-onward-mail' AND ((guide='help.w022' AND version=3) OR (guide='help.w067' AND version=3))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 128 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const searchDatesDraft = migration("20261231140000_help_search_dates");
    await admin.query(searchDatesDraft);
    await admin.query(searchDatesDraft);
    check("Help: the search return date guidance stays private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-search-dates' AND ((guide='help.w036' AND version=4) OR (guide='help.w038' AND version=2))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 130 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const fileProgressDraft = migration("20261231141700_help_file_progress");
    await admin.query(fileProgressDraft);
    await admin.query(fileProgressDraft);
    check("Help: file progress guidance stays private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-progress' AND ((guide='help.w038' AND version=3))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 131 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const mortgageStepsDraft = migration("20261231143100_help_mortgage_steps");
    await admin.query(mortgageStepsDraft);
    await admin.query(mortgageStepsDraft);
    check("Help: both mortgage outcomes remain private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-mortgage-steps' AND ((guide='help.w037' AND version=2))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 132 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const directBookingDraft = migration("20261231150000_help_direct_bookings");
    await admin.query(directBookingDraft);
    await admin.query(directBookingDraft);
    check("Help: new appointments and firm choices stay private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-direct-bookings' AND ((guide='help.w039' AND version=3))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 133 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const surveyAccessDraft = migration("20261231153000_help_survey_access");
    await admin.query(surveyAccessDraft);
    await admin.query(surveyAccessDraft);
    check("Help: surveyor access and current buyer copy stay private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-survey-access' AND ((guide='help.w039' AND version=4) OR (guide='help.w067' AND version=4))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 135 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const mailRetryDraft = migration("20261231160000_help_mail_retry");
    await admin.query(mailRetryDraft);
    await admin.query(mailRetryDraft);
    check("Help: retry review stays a private proposal", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-mail-retry' AND ((guide='help.w070' AND version=5))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 136 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const forecastTargetDraft = migration("20261231163000_help_forecast_target");
    await admin.query(forecastTargetDraft);
    await admin.query(forecastTargetDraft);
    check("Help: forecast target instructions stay private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-forecast-target' AND ((guide='help.w076' AND version=2))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 137 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const mailPreviewDraft = migration("20261231165000_help_mail_preview");
    await admin.query(mailPreviewDraft);
    await admin.query(mailPreviewDraft);
    check("Help: individual preview and chase edit instructions remain private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-mail-preview' AND ((guide='help.w068' AND version=6))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 138 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const immediateMailDraft = migration("20261231171000_help_send_now");
    await admin.query(immediateMailDraft);
    await admin.query(immediateMailDraft);
    check("Help: immediate send and cancellation instructions stay private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-immediate-mail' AND ((guide='help.w070' AND version=6) OR (guide='mail.pending.move' AND version=3) OR (guide='help.w113' AND version=4))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 141 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chaseControlsDraft = migration("20261231174000_help_next_chase");
    await admin.query(chaseControlsDraft);
    await admin.query(chaseControlsDraft);
    check("Help: reviewing or changing a planned chase stays private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chase-controls' AND ((guide='help.w053' AND version=5))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 142 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const sendNowReminderDraft = migration("20261231180500_help_send_now_reminder");
    await admin.query(sendNowReminderDraft);
    await admin.query(sendNowReminderDraft);
    check("Help: counting a successful immediate chase stays private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chase-count' AND ((guide='help.w070' AND version=7))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 143 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const bellClearDraft = migration("20261231183000_help_bell_clear");
    await admin.query(bellClearDraft);
    await admin.query(bellClearDraft);
    check("Help: explicit bell clearing stays a private proposal", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-bell-clear' AND ((guide='help.w013' AND version=4))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 144 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const emailForecastDraft = migration("20261231185000_help_auto_email_forecast");
    await admin.query(emailForecastDraft);
    await admin.query(emailForecastDraft);
    check("Help: Outbox projections are a private proposal", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-email-forecast' AND ((guide='help.w068' AND version=7) OR (guide='help.w052' AND version=3))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 146 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const clientUpdateDraft = migration("20261231192000_help_client_update_review");
    await admin.query(clientUpdateDraft);
    await admin.query(clientUpdateDraft);
    check("Help: Combined client updates remain in private review", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-update-tray' AND ((guide='help.w070' AND version=8) OR (guide='help.w113' AND version=5) OR (guide='help.w068' AND version=8))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 149 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const retiredChatDraft = migration("20261231193500_help_retired_chat_access");
    await admin.query(retiredChatDraft);
    await admin.query(retiredChatDraft);
    check("Help: Retiring linked chat access corrects only the private connection proposal", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-withdraw-whatsapp' AND ((guide='help.w114' AND version=24))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 150 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const reminderStepsDraft = migration("20261231195500_help_chase_steps");
    await admin.query(reminderStepsDraft);
    await admin.query(reminderStepsDraft);
    check("Help: Starting and marking a reminder stays a private proposal", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-manual-chases' AND ((guide='help.w052' AND version=4))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 151 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const taskRequestsDraft = migration("20261231202000_help_task_requests");
    await admin.query(taskRequestsDraft);
    await admin.query(taskRequestsDraft);
    check("Help: File and general task requests stay private until reviewed", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-task-requests' AND ((guide='help.w063' AND version=4) OR (guide='help.w064' AND version=4) OR (guide='help.w065' AND version=5) OR (guide='help.w114' AND version=25))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 155 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const accountSetupDraft = migration("20261231211000_help_own_connections");
    await admin.query(accountSetupDraft);
    await admin.query(accountSetupDraft);
    check("Help: Own connections, setup and writing style remain private proposals", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-own-connections' AND ((guide='help.w008' AND version=2) OR (guide='help.w085' AND version=2) OR (guide='help.w104' AND version=2) OR (guide='help.w077' AND version=4) OR (guide='help.w105' AND version=3) OR (guide='help.w114' AND version=26))`)).rows.length === 6 &&
      (await count()) === original + ids.length + 161 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const existingSetupDraft = migration("20261231214000_help_sale_setup");
    await admin.query(existingSetupDraft);
    await admin.query(existingSetupDraft);
    check("Help: Existing file setup stays a private proposal", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-sale-setup' AND ((guide='help.w023' AND version=5))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 162 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const automationOverviewDraft = migration("20261231220500_help_automation_overview");
    await admin.query(automationOverviewDraft);
    await admin.query(automationOverviewDraft);
    check("Help: Automation coverage and times stay a private draft", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-automation-overview' AND ((guide='help.w073' AND version=2))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 163 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const agencyBillingDraft = migration("20261231225000_help_agency_billing");
    await admin.query(agencyBillingDraft);
    await admin.query(agencyBillingDraft);
    check("Help: Only private guidance changes for the live agency total", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-agency-billing' AND ((guide='help.w082' AND version=6) OR (guide='help.w098' AND version=3) OR (guide='help.w114' AND version=27))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 166 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const exchangeFeeDraft = migration("20261231231000_help_exchange_adjustment");
    await admin.query(exchangeFeeDraft);
    await admin.query(exchangeFeeDraft);
    check("Help: Exchange fee replies stay private until separately reviewed", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-exchange-fees' AND ((guide='help.w040' AND version=2))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 167 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const accountDestinationsDraft = migration("20261231234500_help_account_destinations");
    await admin.query(accountDestinationsDraft);
    await admin.query(accountDestinationsDraft);
    check("Help: Account, device and original invitation handoff stays private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-account-destinations' AND ((guide='help.w114' AND version=28))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 168 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const clientOnboardingDraft = migration("20270101001000_help_client_onboarding");
    await admin.query(clientOnboardingDraft);
    await admin.query(clientOnboardingDraft);
    check("Help: Client creation and connection guidance stays private", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-client-onboarding' AND ((guide='clients.first' AND version=2) OR (guide='help.w114' AND version=29))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 170 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const invoiceSettingsDraft = migration("20270101004000_help_invoice_settings");
    await admin.query(invoiceSettingsDraft);
    await admin.query(invoiceSettingsDraft);
    check("Help: Owner invoice schedule, billing point and layout changes remain private drafts", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-invoice-settings' AND ((guide='help.w097' AND version=3) OR (guide='help.w099' AND version=4) OR (guide='help.w114' AND version=30))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 173 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const expectedExchangeDraft = migration("20270101010500_help_exchange_plan");
    await admin.query(expectedExchangeDraft);
    await admin.query(expectedExchangeDraft);
    check("Help: Expected exchange changes need a fresh review for every affected file", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-expected-exchange' AND ((guide='help.w040' AND version=3))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 174 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const supportFileDraft = migration("20270101012000_help_support_file");
    await admin.query(supportFileDraft);
    await admin.query(supportFileDraft);
    check("Help: One support file needs its own decision for this connection", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-support-file' AND ((guide='help.w108' AND version=6) OR (guide='help.w114' AND version=31))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 176 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const helpFeedbackDraft = migration("20270101014000_help_feedback_requests");
    await admin.query(helpFeedbackDraft);
    await admin.query(helpFeedbackDraft);
    check("Help: Review text feedback or one published guide rating without a screenshot or tracking", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-help-feedback' AND ((guide='help.w109' AND version=9) OR (guide='help.w111' AND version=14) OR (guide='help.w114' AND version=32))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 179 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const agencyIntroductionDraft = migration("20270101020000_help_network_response");
    await admin.query(agencyIntroductionDraft);
    await admin.query(agencyIntroductionDraft);
    check("Help: Only the current owner can respond to this agency introduction", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-agency-introductions' AND ((guide='help.w093' AND version=3) OR (guide='help.w114' AND version=33))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 181 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const emailSuggestionDraft = migration("20270101022000_help_email_suggestions");
    await admin.query(emailSuggestionDraft);
    await admin.query(emailSuggestionDraft);
    check("Help: Each stored email suggestion needs a separate choice", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-email-suggestions' AND ((guide='help.w031' AND version=5) OR (guide='help.w114' AND version=34))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 183 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const activityPrivacyDraft = migration("20270101023500_help_activity_privacy");
    await admin.query(activityPrivacyDraft);
    await admin.query(activityPrivacyDraft);
    check("Help: Agency summaries and activity exclude private progression notes", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-activity-privacy' AND ((guide='help.w022' AND version=4) OR (guide='help.w031' AND version=6))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 185 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const activityThreadDraft = migration("20270101025000_help_activity_threads");
    await admin.query(activityThreadDraft);
    await admin.query(activityThreadDraft);
    check("Help: File activity thread approvals", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-activity-threads' AND ((guide='help.w022' AND version=5) OR (guide='help.w031' AND version=7) OR (guide='help.w114' AND version=35))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 188 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const activityAlertsDraft = migration("20270101031500_help_activity_alerts");
    await admin.query(activityAlertsDraft);
    await admin.query(activityAlertsDraft);
    check("Help: Reply alerts and named colleagues", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-activity-alerts' AND ((guide='help.w013' AND version=5) OR (guide='help.w022' AND version=6) OR (guide='help.w031' AND version=8) OR (guide='help.w114' AND version=36))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 192 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const activitySharingDraft = migration("20270101034500_help_activity_sharing");
    await admin.query(activitySharingDraft);
    await admin.query(activitySharingDraft);
    check("Help: Activity portal sharing and mail disclosure", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-activity-sharing' AND ((guide='help.w022' AND version=7) OR (guide='help.w031' AND version=9) OR (guide='help.w114' AND version=37))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 195 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const clientUpdatesDraft = migration("20270101041000_help_client_updates");
    await admin.query(clientUpdatesDraft);
    await admin.query(clientUpdatesDraft);
    check("Help: Client update records", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-client-updates' AND ((guide='help.w022' AND version=8) OR (guide='help.w031' AND version=10) OR (guide='help.w114' AND version=38))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 198 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const fileSummaryDraft = migration("20270101044000_help_file_summary");
    await admin.query(fileSummaryDraft);
    await admin.query(fileSummaryDraft);
    check("Help: File Summary read and refresh", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-summary' AND ((guide='help.w022' AND version=9) OR (guide='help.w114' AND version=39))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 200 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const signatureDraft = migration("20270101051500_help_email_signatures");
    await admin.query(signatureDraft);
    await admin.query(signatureDraft);
    check("Help: Signature permissions and tests", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-email-signatures' AND ((guide='help.w031' AND version=11) OR (guide='help.w077' AND version=5) OR (guide='help.w093' AND version=4) OR (guide='help.w105' AND version=4) OR (guide='help.w114' AND version=40))`)).rows.length === 5 &&
      (await count()) === original + ids.length + 205 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const automatedWordingDraft = migration("20270101055000_help_automated_wording");
    await admin.query(automatedWordingDraft);
    await admin.query(automatedWordingDraft);
    check("Help: Automated email wording", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-automated-wording' AND ((guide='help.w089' AND version=10) OR (guide='help.w100' AND version=10) OR (guide='help.w114' AND version=41))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 208 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const hubFollowUpDraft = migration("20270101062000_help_hub_follow_up");
    await admin.query(hubFollowUpDraft);
    await admin.query(hubFollowUpDraft);
    check("Help: Hub follow up", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-hub-follow-up' AND ((guide='help.w012' AND version=7) OR (guide='help.w044' AND version=3) OR (guide='help.w114' AND version=42))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 211 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainAgentDraft = migration("20270101065000_help_chain_agent_chases");
    await admin.query(chainAgentDraft);
    await admin.query(chainAgentDraft);
    check("Help: Chain agent chases", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-agent-chases' AND ((guide='help.w048' AND version=4) OR (guide='help.w114' AND version=43))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 213 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainDetailDraft = migration("20270101072000_help_chain_details");
    await admin.query(chainDetailDraft);
    await admin.query(chainDetailDraft);
    check("Help: Private chain details", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-details' AND ((guide='help.w045' AND version=4) OR (guide='help.w046' AND version=4) OR (guide='help.w048' AND version=5) OR (guide='help.w114' AND version=44))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 217 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainChoiceDraft = migration("20270101075000_help_chain_choices");
    await admin.query(chainChoiceDraft);
    await admin.query(chainChoiceDraft);
    check("Help: Chain sale and agent choices", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-choices' AND ((guide='help.w044' AND version=4) OR (guide='help.w045' AND version=5) OR (guide='help.w114' AND version=45))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 220 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainResponseDraft = migration("20270101082000_help_chain_responses");
    await admin.query(chainResponseDraft);
    await admin.query(chainResponseDraft);
    check("Help: Chain responses", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-responses' AND ((guide='help.w028' AND version=7) OR (guide='help.w046' AND version=5) OR (guide='help.w114' AND version=46))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 223 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainComposerDraft = migration("20270101084500_help_chain_composer");
    await admin.query(chainComposerDraft);
    await admin.query(chainComposerDraft);
    check("Help: Group chain composer", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-composer' AND ((guide='help.w067' AND version=5) OR (guide='help.w048' AND version=6) OR (guide='help.w114' AND version=47))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 226 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainJourneysDraft = migration("20270101092000_help_chain_journeys");
    await admin.query(chainJourneysDraft);
    await admin.query(chainJourneysDraft);
    check("Help: Chain journeys", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-journeys' AND ((guide='help.w044' AND version=5) OR (guide='help.w114' AND version=48))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 228 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const teamAssignmentsDraft = migration("20270101094000_help_team_assignments");
    await admin.query(teamAssignmentsDraft);
    await admin.query(teamAssignmentsDraft);
    check("Help: Team assignments", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-team-assignments' AND ((guide='help.w027' AND version=6) OR (guide='help.w080' AND version=4) OR (guide='help.w096' AND version=4) OR (guide='help.w114' AND version=49))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 232 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const serviceHandoverDraft = migration("20270101100500_help_service_handover");
    await admin.query(serviceHandoverDraft);
    await admin.query(serviceHandoverDraft);
    check("Help: Service handover", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-service-handover' AND ((guide='help.w027' AND version=7) OR (guide='help.w114' AND version=50))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 234 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const salePartiesDraft = migration("20270101102500_help_sale_parties");
    await admin.query(salePartiesDraft);
    await admin.query(salePartiesDraft);
    check("Help: Sale parties", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-sale-parties' AND ((guide='help.w024' AND version=6) OR (guide='help.w025' AND version=8) OR (guide='help.w030' AND version=5) OR (guide='help.w114' AND version=51))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 238 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const propertyInformationDraft = migration("20270101104500_help_property_information");
    await admin.query(propertyInformationDraft);
    await admin.query(propertyInformationDraft);
    check("Help: Property information", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-property-information' AND ((guide='help.w018' AND version=7) OR (guide='help.w022' AND version=10) OR (guide='help.w025' AND version=9) OR (guide='help.w114' AND version=52))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 242 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const earlierDraftsProposal = migration("20270101110500_help_earlier_drafts");
    await admin.query(earlierDraftsProposal);
    await admin.query(earlierDraftsProposal);
    check("Help: Earlier drafts", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-earlier-drafts' AND ((guide='help.w018' AND version=8) OR (guide='help.w114' AND version=53))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 244 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const replacementFeeProposal = migration("20270101112500_help_replacement_referrals");
    await admin.query(replacementFeeProposal);
    await admin.query(replacementFeeProposal);
    check("Help: Replacement referrals", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-replacement-fees' AND ((guide='help.w026' AND version=6) OR (guide='help.w029' AND version=9))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 246 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const replacementDraftProposal = migration("20270101114500_help_replacement_draft");
    await admin.query(replacementDraftProposal);
    await admin.query(replacementDraftProposal);
    check("Help: consuming a matching draft and moving joint buyers and file documents is a separate decision from sharing contents", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-replacement-draft' AND ((guide='help.w018' AND version=9) OR (guide='help.w019' AND version=12) OR (guide='help.w029' AND version=10))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 249 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const relistSetupProposal = migration("20270101120500_help_relist_follow_up");
    await admin.query(relistSetupProposal);
    await admin.query(relistSetupProposal);
    check("Help: setup notes and manual chain checks after replacement", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-relist-follow-up' AND ((guide='help.w023' AND version=6) OR (guide='help.w029' AND version=11))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 251 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const clientImportProposal = migration("20270101123000_help_client_import");
    await admin.query(clientImportProposal);
    await admin.query(clientImportProposal);
    check("Help: owner imports for eligible client sales remain separate from agency imports", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-client-import' AND ((guide='help.w093' AND version=5) OR (guide='help.w114' AND version=54))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 253 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const claimedSaleProposal = migration("20270101125500_help_claim_history");
    await admin.query(claimedSaleProposal);
    await admin.query(claimedSaleProposal);
    check("Help: confirm past steps after a human claim", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-claim-history' AND ((guide='help.w023' AND version=7))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 254 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const teamNoteProposal = migration("20270101132000_help_team_notes");
    await admin.query(teamNoteProposal);
    await admin.query(teamNoteProposal);
    check("Help: send one general note without a separate alert", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-team-notes' AND ((guide='help.w063' AND version=5))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 255 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const surveyQuoteLinkProposal = migration("20270101134500_help_survey_quote_link");
    await admin.query(surveyQuoteLinkProposal);
    await admin.query(surveyQuoteLinkProposal);
    check("Help: reviewing the private survey quote invitation", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-survey-quote-link' AND ((guide='help.w039' AND version=5))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 256 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const invoiceIssueProposal = migration("20270101141000_help_invoice_issue");
    await admin.query(invoiceIssueProposal);
    await admin.query(invoiceIssueProposal);
    check("Help: reviewing and emailing a current client invoice", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-invoice-issue' AND ((guide='help.w099' AND version=5))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 257 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const billingPagesProposal = migration("20270101143000_help_billing_pages");
    await admin.query(billingPagesProposal);
    await admin.query(billingPagesProposal);
    check("Help: opening the correct signed-in billing page", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-billing-pages' AND ((guide='help.w082' AND version=7) OR (guide='help.w097' AND version=4) OR (guide='help.w098' AND version=4) OR (guide='help.w099' AND version=6))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 261 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const clientReplyInboxProposal = migration("20270101150000_help_client_reply_inbox");
    await admin.query(clientReplyInboxProposal);
    await admin.query(clientReplyInboxProposal);
    check("Help: separating personal connections from client reply inboxes", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-client-reply-inbox' AND ((guide='help.w085' AND version=3) OR (guide='help.w095' AND version=4) OR (guide='help.w104' AND version=3))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 264 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const checkedSyncProposal = migration("20270101153000_help_checked_sync");
    await admin.query(checkedSyncProposal);
    await admin.query(checkedSyncProposal);
    check("Help: checking a single inbox and keeping all filing inside TSP", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-checked-sync' AND ((guide='help.w072' AND version=4) OR (guide='help.w085' AND version=4) OR (guide='help.w104' AND version=4))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 267 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chaseExampleProposal = migration("20270101160000_help_chase_example");
    await admin.query(chaseExampleProposal);
    await admin.query(chaseExampleProposal);
    check("Help: previewing a fictional client chase without a delivery or a link", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chase-example' AND ((guide='help.w089' AND version=11) OR (guide='help.w100' AND version=11))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 269 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const emailDesignProposal = migration("20270101163000_help_email_design");
    await admin.query(emailDesignProposal);
    await admin.query(emailDesignProposal);
    check("Help: separating a personal test from a shared email design change", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-email-design' AND ((guide='help.w089' AND version=12) OR (guide='help.w095' AND version=5) OR (guide='help.w100' AND version=12) OR (guide='help.w102' AND version=4))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 273 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const analyticsProposal = migration("20270101170000_help_mcp_analytics");
    await admin.query(analyticsProposal);
    await admin.query(analyticsProposal);
    check("Help: Analytics periods, income and the team boards", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-analytics' AND ((guide='help.w076' AND version=3))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 274 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const insightsProposal = migration("20270101173000_help_mcp_insights");
    await admin.query(insightsProposal);
    await admin.query(insightsProposal);
    check("Help: automated email coverage and chase outcomes", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-mcp-insights' AND ((guide='help.w068' AND version=9) OR (guide='help.w073' AND version=3))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 276 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const professionalContactsProposal = migration("20270101180000_help_mcp_professional_contacts");
    await admin.query(professionalContactsProposal);
    await admin.query(professionalContactsProposal);
    check("Help: shared directory and private solicitor details", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-mcp-professional-contacts' AND ((guide='help.w025' AND version=10) OR (guide='help.w074' AND version=3))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 278 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const portalInvitationProposal = migration("20270101183000_help_mcp_portal_invitations");
    await admin.query(portalInvitationProposal);
    await admin.query(portalInvitationProposal);
    check("Help: new and repeated portal invitations", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-mcp-portal-invitations' AND ((guide='help.w032' AND version=4))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 279 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const referralFeesProposal = migration("20270101190000_help_mcp_referral_fees");
    await admin.query(referralFeesProposal);
    await admin.query(referralFeesProposal);
    check("Help: commercial fee changes", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-referral-fees' AND ((guide='help.w026' AND version=7))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 280 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const enquiryProgressProposal = migration("20270101193000_help_mcp_enquiry_progress");
    await admin.query(enquiryProgressProposal);
    await admin.query(enquiryProgressProposal);
    check("Help: enquiry progress and satisfaction", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-enquiry-progress' AND ((guide='help.w055' AND version=4))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 281 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const careTimingProposal = migration("20270101200000_help_mcp_care_timing");
    await admin.query(careTimingProposal);
    await admin.query(careTimingProposal);
    check("Help: contact timing and call outcomes", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-care-timing' AND ((guide='help.w058' AND version=3))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 282 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const portalDefaultsProposal = migration("20270101203000_help_mcp_portal_defaults");
    await admin.query(portalDefaultsProposal);
    await admin.query(portalDefaultsProposal);
    check("Help: agency and business portal defaults", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-portal-defaults' AND ((guide='help.w090' AND version=4) OR (guide='help.w101' AND version=3))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 284 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const personalSenderProposal = migration("20270101210000_help_mcp_personal_sender");
    await admin.query(personalSenderProposal);
    await admin.query(personalSenderProposal);
    check("Help: work inbox and personal sending", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-personal-sender' AND ((guide='help.w085' AND version=5) OR (guide='help.w104' AND version=5) OR (guide='help.w087' AND version=3) OR (guide='help.w102' AND version=5))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 288 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const taskUndoProposal = migration("20270101213000_help_mcp_task_undo");
    await admin.query(taskUndoProposal);
    await admin.query(taskUndoProposal);
    check("Help: restoring the previous overdue date", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-task-undo' AND ((guide='help.w064' AND version=5))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 289 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const todoWorkspaceProposal = migration("20270101220000_help_mcp_todo_workspace");
    await admin.query(todoWorkspaceProposal);
    await admin.query(todoWorkspaceProposal);
    check("Help: file tasks and reviews", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-todo-workspace' AND ((guide='help.w065' AND version=6))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 290 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const stepReviewProposal = migration("20270101223000_help_mcp_step_review");
    await admin.query(stepReviewProposal);
    await admin.query(stepReviewProposal);
    check("Help: reviewing milestone corrections", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-step-corrections' AND ((guide='help.w037' AND version=3))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 291 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const fileSectionsProposal = migration("20270101230000_help_mcp_file_sections");
    await admin.query(fileSectionsProposal);
    await admin.query(fileSectionsProposal);
    check("Help: available property sections and restricted Messages links", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-sections' AND ((guide='help.w022' AND version=11) OR (guide='help.w034' AND version=2))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 293 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const alertStatusProposal = migration("20270101233000_help_mcp_alert_status");
    await admin.query(alertStatusProposal);
    await admin.query(alertStatusProposal);
    check("Help: alert registration count, file restrictions and consent", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-alert-status' AND ((guide='help.w083' AND version=5) OR (guide='help.w107' AND version=5) OR (guide='help.w114' AND version=55))`)).rows.length === 3 &&
      (await count()) === original + ids.length + 296 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const firstSaleProposal = migration("20270101234500_help_mcp_first_sale");
    await admin.query(firstSaleProposal);
    await admin.query(firstSaleProposal);
    check("Help: first sale guidance and personal checklist", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-first-sale' AND ((guide='help.w008' AND version=3))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 297 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const hubChecksProposal = migration("20270102000500_help_mcp_hub_checks");
    await admin.query(hubChecksProposal);
    await admin.query(hubChecksProposal);
    check("Help: Hub enquiry and search checks", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-hub-checks' AND ((guide='help.w012' AND version=8))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 298 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainDeliveryProposal = migration("20270102002000_help_mcp_chain_delivery");
    await admin.query(chainDeliveryProposal);
    await admin.query(chainDeliveryProposal);
    check("Help: manual chases and chain update delivery", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-delivery' AND ((guide='help.w048' AND version=7))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 299 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const taskStatusProposal = migration("20270102004000_help_mcp_task_status");
    await admin.query(taskStatusProposal);
    await admin.query(taskStatusProposal);
    check("Help: shared review status and repeat requests", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-task-status' AND ((guide='help.w064' AND version=6))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 300 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainRecipientsProposal = migration("20270102005000_help_chain_recipients");
    await admin.query(chainRecipientsProposal);
    await admin.query(chainRecipientsProposal);
    check("Help: recheck automatic chain updates", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-recipients' AND ((guide='help.w048' AND version=8))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 301 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const exchangeScheduleProposal = migration("20270102005500_help_exchange_schedule");
    await admin.query(exchangeScheduleProposal);
    await admin.query(exchangeScheduleProposal);
    check("Help: Exchange Day status and automatic email checks", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-exchange-schedule' AND ((guide='help.w040' AND version=4))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 302 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const assignedNotesProposal = migration("20270102010000_help_assigned_notes");
    await admin.query(assignedNotesProposal);
    await admin.query(assignedNotesProposal);
    check("Help: private team notes for assigned progressors", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-private-activity' AND ((guide='help.w031' AND version=12))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 303 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const namedSellerProposal = migration("20270102010300_help_named_sellers");
    await admin.query(namedSellerProposal);
    await admin.query(namedSellerProposal);
    check("Help: individual sellers and portal readers", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-named-sellers' AND ((guide='help.w022' AND version=12) OR (guide='help.w031' AND version=13))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 305 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const directUpdateProposal = migration("20270102010400_help_direct_client_updates");
    await admin.query(directUpdateProposal);
    await admin.query(directUpdateProposal);
    check("Help: direct updates and current recipients", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-direct-updates' AND ((guide='help.w022' AND version=13) OR (guide='help.w031' AND version=14))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 307 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const summaryStreetProposal = migration("20270102010410_help_summary_street_lines");
    await admin.query(summaryStreetProposal);
    await admin.query(summaryStreetProposal);
    check("Help: street lines on both properties", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-summary-streets' AND ((guide='help.w022' AND version=14))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 308 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const hubDiaryDecision = migration("20270102010420_help_hub_diary_file_access");
    await admin.query(hubDiaryDecision);
    await admin.query(hubDiaryDecision);
    check("Help: Hub diary and snooze permissions", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-hub-diary-access' AND ((guide='help.w012' AND version=9))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 309 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainCopyDecision = migration("20270102010430_help_chain_client_copies");
    await admin.query(chainCopyDecision);
    await admin.query(chainCopyDecision);
    check("Help: current clients on agent emails", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-client-copies' AND ((guide='help.w048' AND version=9))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 310 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainReplyDecision = migration("20270102010440_help_chain_responses_guard");
    await admin.query(chainReplyDecision);
    await admin.query(chainReplyDecision);
    check("Help: withdraw too and onward purchase holds", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-replies' AND ((guide='help.w028' AND version=8) OR (guide='help.w046' AND version=6))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 312 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const chainGroupDecision = migration("20270102010450_help_chain_group_drafts");
    await admin.query(chainGroupDecision);
    await admin.query(chainGroupDecision);
    check("Help: current progress and agents in chain drafts", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-chain-group-drafts' AND ((guide='help.w067' AND version=6) OR (guide='help.w048' AND version=10))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 314 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const contactHistoryDecision = migration("20270102010455_help_contact_history");
    await admin.query(contactHistoryDecision);
    await admin.query(contactHistoryDecision);
    check("Help: contact removal preserves file history", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-contact-history' AND ((guide='help.w025' AND version=11))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 315 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const clientPriceDecision = migration("20270102010458_help_client_price");
    await admin.query(clientPriceDecision);
    await admin.query(clientPriceDecision);
    check("Help: agreed price on an imported sale", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-client-price' AND ((guide='help.w093' AND version=6))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 316 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const quoteRecipientDecision = migration("20270102010600_help_legacy_quote_link");
    await admin.query(quoteRecipientDecision);
    await admin.query(quoteRecipientDecision);
    check("Help: current recipients on older managed sales", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-quote-recipient' AND ((guide='help.w039' AND version=6))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 317 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const brokerApplicationDecision = migration("20270102010610_help_broker_application");
    await admin.query(brokerApplicationDecision);
    await admin.query(brokerApplicationDecision);
    check("Help: skipped applications do not earn a broker fee", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-broker-application' AND ((guide='help.w026' AND version=8))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 318 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const surveyBookingDecision = migration("20270102010620_help_current_survey_booking");
    await admin.query(surveyBookingDecision);
    await admin.query(surveyBookingDecision);
    check("Help: current buyer survey booking and reversal", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-survey-booking' AND ((guide='help.w037' AND version=4) OR (guide='help.w039' AND version=7))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 320 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const initialCountsDecision = migration("20270102010630_help_initial_counts");
    await admin.query(initialCountsDecision);
    await admin.query(initialCountsDecision);
    check("Help: file counts on first open", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-initial-counts' AND ((guide='help.w022' AND version=15))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 321 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const fileMessagesProposal = migration("20270102011000_help_mcp_file_messages");
    await admin.query(fileMessagesProposal);
    await admin.query(fileMessagesProposal);
    check("Help: staff pilot conversations on a file", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-file-messages' AND ((guide='help.w034' AND version=3))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 322 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const savedChecksProposal = migration("20270102012000_help_mcp_saved_fields");
    await admin.query(savedChecksProposal);
    await admin.query(savedChecksProposal);
    check("Help: check saved details without sharing the source", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-saved-fields' AND ((guide='help.w018' AND version=10) OR (guide='help.w019' AND version=13))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 324 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const documentCheckProposal = migration("20270102013000_help_mcp_document_check");
    await admin.query(documentCheckProposal);
    await admin.query(documentCheckProposal);
    check("Help: document selection and matching metadata", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-document-check' AND ((guide='help.w033' AND version=4))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 325 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const personalAddressProposal = migration("20270102014500_help_mcp_personal_address");
    await admin.query(personalAddressProposal);
    await admin.query(personalAddressProposal);
    check("Help: verified personal tests and cancelling a pending address", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-personal-address' AND ((guide='help.w087' AND version=4))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 326 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const exchangeReadinessProposal = migration("20270102020000_help_mcp_exchange_readiness");
    await admin.query(exchangeReadinessProposal);
    await admin.query(exchangeReadinessProposal);
    check("Help: Exchange Day readiness under current file access", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-exchange-readiness' AND ((guide='help.w040' AND version=5))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 327 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const profilePhotoProposal = migration("20270102021500_help_mcp_profile_photo");
    await admin.query(profilePhotoProposal);
    await admin.query(profilePhotoProposal);
    check("Help: one personal profile photo reset", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-profile-photo' AND ((guide='help.w077' AND version=6))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 328 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const agencyMemberProposal = migration("20270102023000_help_mcp_agency_member");
    await admin.query(agencyMemberProposal);
    await admin.query(agencyMemberProposal);
    check("Help: director team review and reconnection", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-agency-member' AND ((guide='help.w080' AND version=5) OR (guide='help.w114' AND version=56))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 330 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const cancelInviteProposal = migration("20270102024500_help_cancel_team_invitation");
    await admin.query(cancelInviteProposal);
    await admin.query(cancelInviteProposal);
    check("Help: director cancellation of a pending invitation", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-cancel-invitation' AND ((guide='help.w080' AND version=6))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 331 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const teamInvitationProposal = migration("20270102030000_help_mcp_team_invitations");
    await admin.query(teamInvitationProposal);
    await admin.query(teamInvitationProposal);
    check("Help: team invitation and resend review", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-team-invitations' AND ((guide='help.w080' AND version=7))`)).rows.length === 1 &&
      (await count()) === original + ids.length + 332 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const logoProposal = migration("20270102031500_help_mcp_logo_controls");
    await admin.query(logoProposal);
    await admin.query(logoProposal);
    check("Help: agency and invoice logo changes", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-logos' AND ((guide='help.w089' AND version=13) OR (guide='help.w095' AND version=6) OR (guide='help.w097' AND version=5) OR (guide='help.w099' AND version=7))`)).rows.length === 4 &&
      (await count()) === original + ids.length + 336 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const progressionTeamProposal = migration("20270102034500_help_mcp_progression_team");
    await admin.query(progressionTeamProposal);
    await admin.query(progressionTeamProposal);
    check("Help: progression team seats and owner reconnection", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-progression-team' AND ((guide='help.w096' AND version=5) OR (guide='help.w114' AND version=57))`)).rows.length === 2 &&
      (await count()) === original + ids.length + 338 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const disconnectProposal = migration("20270102041000_help_mcp_disconnect_inbox");
    await admin.query(disconnectProposal);
    await admin.query(disconnectProposal);
    check("Help: disconnect one personal inbox", (await admin.query(`SELECT guide FROM "HelpRevision" WHERE decision='draft' AND actor IS NULL
      AND source='jan04-disconnect-inbox' AND guide IN ('help.w085','help.w104') AND version=6`)).rows.length === 2 &&
      (await count()) === original + ids.length + 340 && (await admin.query('SELECT 1 FROM "HelpRelease"')).rowCount === 0);

    const { guides, validCopy } = await import("../lib/command/help/registry");
    const proposals = await admin.query(`SELECT * FROM (
      SELECT DISTINCT ON (guide) guide, copy, source FROM "HelpRevision" ORDER BY guide,version DESC
    ) latest WHERE source LIKE 'jan04-%'`);
    const invalid = proposals.rows.filter(({ guide, copy }) => {
      const item = guides.find(g => g.id === guide);
      return !item || !validCopy(item, copy);
    });
    check("Help: latest January drafts meet Command field limits " + invalid.map(row => row.guide).join(", "),
      proposals.rows.length > 0 && invalid.length === 0);
    const connection = proposals.rows.find(row => row.guide === "help.w114");
    check("Help: connection guidance excludes retired chat access and retains document approval",
      !!connection && !/whatsapp/i.test(JSON.stringify(connection.copy)) &&
      /document/i.test(connection.copy.finish) && /separate approval/i.test(connection.copy.finish));

    await admin.query("ROLLBACK TO SAVEPOINT seeded");
    newGuides.push("help.w089", "help.w095", "help.w097", "help.w099");
    newGuides.push("help.w080");
    newGuides.push("help.w080");
    newGuides.push("help.w080", "help.w114");
    newGuides.push("help.w077");
    newGuides.push("help.w040");
    newGuides.push("help.w087");
    newGuides.push("help.w033");
    newGuides.push("help.w018", "help.w019");
    newGuides.push("help.w034");
    newGuides.push("help.w022");
    newGuides.push("help.w037", "help.w039");
    newGuides.push("help.w026");
    newGuides.push("help.w039");
    newGuides.push("help.w093");
    newGuides.push("help.w025");
    newGuides.push("help.w067", "help.w048");
    newGuides.push("help.w028", "help.w046");
    newGuides.push("help.w048");
    newGuides.push("help.w012");
    newGuides.push("help.w022");
    newGuides.push("help.w022", "help.w031");
    newGuides.push("help.w022", "help.w031");
    newGuides.push("help.w031");
    newGuides.push("help.w040");
    newGuides.push("help.w048");
    newGuides.push("help.w064");
    newGuides.push("help.w048");
    newGuides.push("help.w012");
    newGuides.push("help.w008");
    newGuides.push("help.w083", "help.w107", "help.w114");
    newGuides.push("help.w022", "help.w034");
    newGuides.push("help.w037");
    newGuides.push("help.w065");
    newGuides.push("help.w064");
    newGuides.push("help.w085", "help.w104", "help.w087", "help.w102");
    newGuides.push("help.w090", "help.w101");
    newGuides.push("help.w058");
    newGuides.push("help.w055");
    newGuides.push("help.w026");
    newGuides.push("help.w032");
    newGuides.push("help.w025", "help.w074");
    newGuides.push("help.w068", "help.w073");
    newGuides.push("help.w076");
    newGuides.push("help.w089", "help.w095", "help.w100", "help.w102");
    newGuides.push("help.w089", "help.w100");
    newGuides.push("help.w072", "help.w085", "help.w104");
    newGuides.push("help.w085", "help.w095", "help.w104");
    newGuides.push("help.w082", "help.w097", "help.w098", "help.w099");
    newGuides.push("help.w099");
    newGuides.push("help.w039");
    newGuides.push("help.w063");
    newGuides.push("help.w023");
    newGuides.push("help.w093", "help.w114");
    newGuides.push("help.w023", "help.w029");
    newGuides.push("help.w018", "help.w019", "help.w029");
    newGuides.push("help.w026", "help.w029");
    newGuides.push("help.w018", "help.w114");
    newGuides.push("help.w018", "help.w022", "help.w025", "help.w114");
    newGuides.push("help.w024", "help.w025", "help.w030", "help.w114");
    newGuides.push("help.w027", "help.w114");
    newGuides.push("help.w027", "help.w080", "help.w096", "help.w114");
    newGuides.push("help.w044", "help.w114");
    newGuides.push("help.w067", "help.w048", "help.w114");
    newGuides.push("help.w028", "help.w046", "help.w114");
    newGuides.push("help.w044", "help.w045", "help.w114");
    newGuides.push("help.w045", "help.w046", "help.w048", "help.w114");
    newGuides.push("help.w048", "help.w114");
    newGuides.push("help.w012", "help.w044", "help.w114");
    newGuides.push("help.w089", "help.w100", "help.w114");
    newGuides.push("help.w031", "help.w077", "help.w093", "help.w105", "help.w114");
    newGuides.push("help.w022", "help.w114");
    newGuides.push("help.w022", "help.w031", "help.w114");
    newGuides.push("help.w022", "help.w031", "help.w114");
    newGuides.push("help.w013", "help.w022", "help.w031", "help.w114");
    newGuides.push("help.w022", "help.w031", "help.w114");
    newGuides.push("help.w022", "help.w031");
    newGuides.push("help.w031", "help.w114");
    newGuides.push("help.w093", "help.w114");
    newGuides.push("help.w109", "help.w111", "help.w114");
    newGuides.push("help.w108", "help.w114");
    newGuides.push("help.w040");
    newGuides.push("help.w097", "help.w099", "help.w114");
    newGuides.push("clients.first", "help.w114");
    newGuides.push("help.w114");
    newGuides.push("help.w040");
    newGuides.push("help.w082", "help.w098", "help.w114");
    newGuides.push("help.w073");
    newGuides.push("help.w023");
    newGuides.push("help.w008", "help.w085", "help.w104", "help.w077", "help.w105", "help.w114");
    newGuides.push("help.w063", "help.w064", "help.w065", "help.w114");
    newGuides.push("help.w052");
    newGuides.push("help.w114");
    newGuides.push("help.w070", "help.w113", "help.w068");
    newGuides.push("help.w068", "help.w052");
    newGuides.push("help.w013");
    newGuides.push("help.w070");
    newGuides.push("help.w053");
    newGuides.push("help.w070", "mail.pending.move", "help.w113");
    newGuides.push("help.w068");
    newGuides.push("help.w076");
    newGuides.push("help.w070");
    newGuides.push("help.w039", "help.w067");
    newGuides.push("help.w039");
    newGuides.push("help.w037");
    newGuides.push("help.w038");
    newGuides.push("help.w036", "help.w038");
    newGuides.push("help.w022", "help.w067");
    newGuides.push("help.w025", "help.w045");
    newGuides.push("help.w022", "help.w048");
    newGuides.push("help.w028");
    newGuides.push("help.w071", "help.w090");
    newGuides.push("help.w072", "help.w114");
    newGuides.push("help.w067", "help.w031", "help.w113");
    newGuides.push("help.w045", "help.w046", "help.w048");
    newGuides.push("help.w061", "help.w050", "help.w036", "help.w052", "help.w024", "help.w026", "help.w053", "help.w051", "help.w009", "help.w049", "files.find", "help.w043", "help.w055", "help.w056", "help.w054", "help.w066", "help.w041", "help.w074", "help.w019", "help.w099", "help.w020", "help.w013", "help.w081", "help.w086", "help.w087", "help.w102", "help.w075", "help.w035", "help.w089", "help.w091", "help.w014", "help.w088", "templates.share", "help.w093", "help.w094", "help.w095", "help.w018");
    await admin.query('UPDATE "HelpRevision" SET actor=$1 WHERE guide=ANY($2)', ["owner", newGuides]);
    await admin.query(`
      UPDATE "HelpRevision" SET actor='owner' WHERE guide IN ('help.w010','help.w015','help.w070','help.w111');
      INSERT INTO "HelpRelease" (guide,version) VALUES ('help.w029',5);
      UPDATE "HelpRevision" SET actor='owner' WHERE guide IN ('help.w016','help.w017','help.w025','help.w028','help.w031','help.w032','help.w039');
      UPDATE "HelpRevision" SET fingerprint='different' WHERE guide='help.w030';
      UPDATE "HelpRevision" SET actor='editor' WHERE guide='help.w062';
      INSERT INTO "HelpRevision" (guide,version,decision,copy,reason,source,fingerprint)
        SELECT guide,3,'draft',copy,'Later edit',source,fingerprint FROM "HelpRevision" WHERE guide='help.w063' AND version=2;
      UPDATE "HelpRevision" SET copy=copy || '{"retry":"Edited."}'::jsonb WHERE guide='help.w064';
      UPDATE "HelpRevision" SET decision='rejected' WHERE guide='help.w065';
      INSERT INTO "HelpRevision" (guide,version,decision,copy,reason,source,fingerprint)
        VALUES ('help.w114',1,'draft','{}','Existing draft','editor','different');
    `);
    await admin.query(`INSERT INTO "HelpRelease" (guide,version) VALUES ('help.w033',2), ('help.w112',3), ('help.w068',2), ('mail.pending.move',1), ('help.w113',1),
      ('help.w057',1), ('help.w058',1), ('help.w059',1), ('help.w060',1)`);
    const history = async () => (await admin.query(`SELECT
      (SELECT jsonb_agg(r ORDER BY guide,version) FROM "HelpRevision" r WHERE guide=ANY($1)) AS revisions,
      (SELECT jsonb_agg(l ORDER BY guide) FROM "HelpRelease" l) AS releases`, [[...ids, ...newGuides, "help.w010", "help.w015", "help.w111", "help.w033", "help.w112", "help.w068", "help.w070", "mail.pending.move", "help.w113", "help.w057", "help.w058", "help.w059", "help.w060"]])).rows[0];
    const before = await history();
    await admin.query(candidate);
    const protectedCount = await count();
    await admin.query(documentDrafts);
    await admin.query(handoverDrafts);
    await admin.query(pendingDrafts);
    await admin.query(careDrafts);
    await admin.query(stickyDrafts);
    await admin.query(accessDrafts);
    await admin.query(replacementDrafts);
    await admin.query(guidanceDrafts);
    await admin.query(checkDrafts);
    await admin.query(outcomeDrafts);
    await admin.query(optionDrafts);
    await admin.query(timingDrafts);
    await admin.query(alertDrafts);
    await admin.query(scriptDrafts);
    await admin.query(hubDrafts);
    await admin.query(templateDrafts);
    await admin.query(agencyDrafts);
    await admin.query(privateDrafts);
    await admin.query(chatDrafts);
    await admin.query(partnerDrafts);
    await admin.query(senderDrafts);
    await admin.query(requestDrafts);
    await admin.query(bellDrafts);
    await admin.query(importDrafts);
    await admin.query(invoiceDrafts);
    await admin.query(memoDrafts);
    await admin.query(directoryDrafts);
    await admin.query(paymentDrafts);
    await admin.query(taskDrafts);
    await admin.query(dateDrafts);
    await admin.query(updatesFeedDrafts);
    await admin.query(mailViewDrafts);
    await admin.query(enquiryQueueDrafts);
    await admin.query(enquiryActionDrafts);
    await admin.query(diaryDrafts);
    await admin.query(searchDrafts);
    await admin.query(pageDrafts);
    await admin.query(privacyDrafts);
    await admin.query(supportReadDrafts);
    await admin.query(reminderDueDrafts);
    await admin.query(timelineDrafts);
    await admin.query(propertyEditDrafts);
    await admin.query(manualChaseDrafts);
    await admin.query(completionDrafts);
    await admin.query(careDetailsDraft);
    await admin.query(wordingDraft);
    await admin.query(chainSetupDraft);
    await admin.query(composedMailDraft);
    await admin.query(unfiledMailDraft);
    await admin.query(clientSettingsDraft);
    await admin.query(holdDetailsDraft);
    await admin.query(linkedSalesDraft);
    await admin.query(linkedPeopleDraft);
    await admin.query(onwardMailDraft);
    await admin.query(searchDatesDraft);
    await admin.query(fileProgressDraft);
    await admin.query(mortgageStepsDraft);
    await admin.query(directBookingDraft);
    await admin.query(surveyAccessDraft);
    await admin.query(mailRetryDraft);
    await admin.query(forecastTargetDraft);
    await admin.query(mailPreviewDraft);
    await admin.query(immediateMailDraft);
    await admin.query(chaseControlsDraft);
    await admin.query(sendNowReminderDraft);
    await admin.query(bellClearDraft);
    await admin.query(emailForecastDraft);
    await admin.query(clientUpdateDraft);
    await admin.query(retiredChatDraft);
    await admin.query(reminderStepsDraft);
    await admin.query(taskRequestsDraft);
    await admin.query(accountSetupDraft);
    await admin.query(existingSetupDraft);
    await admin.query(automationOverviewDraft);
    await admin.query(agencyBillingDraft);
    await admin.query(exchangeFeeDraft);
    await admin.query(accountDestinationsDraft);
    await admin.query(clientOnboardingDraft);
    await admin.query(invoiceSettingsDraft);
    await admin.query(expectedExchangeDraft);
    await admin.query(supportFileDraft);
    await admin.query(helpFeedbackDraft);
    await admin.query(agencyIntroductionDraft);
    await admin.query(emailSuggestionDraft);
    await admin.query(activityPrivacyDraft);
    await admin.query(activityThreadDraft);
    await admin.query(activityAlertsDraft);
    await admin.query(activitySharingDraft);
    await admin.query(clientUpdatesDraft);
    await admin.query(fileSummaryDraft);
    await admin.query(signatureDraft);
    await admin.query(automatedWordingDraft);
    await admin.query(hubFollowUpDraft);
    await admin.query(chainAgentDraft);
    await admin.query(chainDetailDraft);
    await admin.query(chainChoiceDraft);
    await admin.query(chainResponseDraft);
    await admin.query(chainComposerDraft);
    await admin.query(chainJourneysDraft);
    await admin.query(teamAssignmentsDraft);
    await admin.query(serviceHandoverDraft);
    await admin.query(salePartiesDraft);
    await admin.query(propertyInformationDraft);
    await admin.query(earlierDraftsProposal);
    await admin.query(replacementFeeProposal);
    await admin.query(replacementDraftProposal);
    await admin.query(relistSetupProposal);
    await admin.query(clientImportProposal);
    await admin.query(claimedSaleProposal);
    await admin.query(teamNoteProposal);
    await admin.query(surveyQuoteLinkProposal);
    await admin.query(invoiceIssueProposal);
    await admin.query(billingPagesProposal);
    await admin.query(clientReplyInboxProposal);
    await admin.query(checkedSyncProposal);
    await admin.query(chaseExampleProposal);
    await admin.query(emailDesignProposal);
    await admin.query(analyticsProposal);
    await admin.query(insightsProposal);
    await admin.query(professionalContactsProposal);
    await admin.query(portalInvitationProposal);
    await admin.query(referralFeesProposal);
    await admin.query(enquiryProgressProposal);
    await admin.query(careTimingProposal);
    await admin.query(portalDefaultsProposal);
    await admin.query(personalSenderProposal);
    await admin.query(taskUndoProposal);
    await admin.query(todoWorkspaceProposal);
    await admin.query(stepReviewProposal);
    await admin.query(fileSectionsProposal);
    await admin.query(alertStatusProposal);
    await admin.query(firstSaleProposal);
    await admin.query(hubChecksProposal);
    await admin.query(chainDeliveryProposal);
    await admin.query(taskStatusProposal);
    await admin.query(chainRecipientsProposal);
    await admin.query(exchangeScheduleProposal);
    await admin.query(assignedNotesProposal);
    await admin.query(namedSellerProposal);
    await admin.query(directUpdateProposal);
    await admin.query(summaryStreetProposal);
    await admin.query(hubDiaryDecision);
    await admin.query(chainCopyDecision);
    await admin.query(chainReplyDecision);
    await admin.query(chainGroupDecision);
    await admin.query(contactHistoryDecision);
    await admin.query(clientPriceDecision);
    await admin.query(quoteRecipientDecision);
    await admin.query(brokerApplicationDecision);
    await admin.query(surveyBookingDecision);
    await admin.query(initialCountsDecision);
    await admin.query(fileMessagesProposal);
    await admin.query(savedChecksProposal);
    await admin.query(documentCheckProposal);
    await admin.query(personalAddressProposal);
    await admin.query(exchangeReadinessProposal);
    await admin.query(profilePhotoProposal);
    await admin.query(agencyMemberProposal);
    await admin.query(cancelInviteProposal);
    await admin.query(teamInvitationProposal);
    await admin.query(logoProposal);
    await admin.query(progressionTeamProposal);
    await admin.query(disconnectProposal);
    check("Help: edited or released assistant guidance is protected", (await count()) === protectedCount);
    check("Help: no changes to edited, released, rejected, stale or superseded guides",
      JSON.stringify(before) === JSON.stringify(await history()));
  } finally {
    await admin.query("ROLLBACK");
  }
}

async function main(): Promise<void> {
  let failures = 0;
  const check = (label: string, ok: boolean, detail = "") => { say(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` -- ${detail}` : ""}`); if (!ok) failures++; };

  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { PrismaClient: PC } = await import("@prisma/client");

  say("\nLocal acceptance environment -- bringing up an isolated embedded postgres (real schema + fictitious seed)...");
  const pg = await startCanonicalPg({ port: PORT, dir: DIR, log: (s) => say("  " + s) });
  // From here the app code sees the embedded DB as its database.
  process.env.DATABASE_URL = pg.prismaAppUrl;
  process.env.DIRECT_URL = pg.superuserUrl;

  // ── ISOLATION VERIFICATION (fail-closed — abort before ANY mutation if anything looks wrong) ──
  say("\n=== Isolation + external-side-effects verification (before any mutation) ===");
  const urls = [pg.superuserUrl, pg.appUrl, pg.mcpUrl, process.env.DATABASE_URL ?? "", process.env.DIRECT_URL ?? ""];
  const loopbackOnly = urls.every((u) => !u || /@(127\.0\.0\.1|localhost):/.test(u));
  check("DB is loopback only (127.0.0.1/localhost) -- no prod/staging host", loopbackOnly, urls.join(" "));
  // The known prod/staging Supabase project refs must appear NOWHERE in the resolved DB urls.
  const FORBIDDEN_HOSTS = ["gmkfustgwipgihpmpjpr", "etidawkbqctarmsdjoxp", "supabase.co", "pooler.supabase.com"];
  const noForbidden = urls.every((u) => FORBIDDEN_HOSTS.every((h) => !u.includes(h)));
  check("no production/staging Supabase host in any DB url", noForbidden);
  check("external email disabled (empty SendGrid key + dev redirect sink)", process.env.SENDGRID_API_KEY === "" && !!process.env.DEV_EMAIL_REDIRECT);
  check("external payments disabled (no Stripe secret)", !process.env.STRIPE_SECRET_KEY);
  check("push + WhatsApp disabled (no creds)", !process.env.VAPID_PRIVATE_KEY && !process.env.WHATSAPP_ACCESS_TOKEN);
  check("MCP globally disabled + delivery intercept forced", process.env.MCP_GLOBAL_DISABLE === "true" && process.env.MCP_DELIVERY_MODE === "intercept");
  if (!loopbackOnly || !noForbidden) {
    say("\nISOLATION CHECK FAILED -- aborting before any mutation. This environment is NOT safely isolated.");
    await pg.stop();
    process.exit(1);
  }

  // createSaleFlow starts the full reminder evaluation without delaying the
  // interactive response. Observe the real app client's queries only inside
  // this isolated runner. Let each query's continuation enqueue the next one
  // before deciding that teardown is safe.
  const { prisma } = await import("@/lib/prisma");
  const running = new Set<Promise<unknown>>();
  let sequence = 0;
  let reminderReads = 0;
  prisma.$use(async (params, next) => {
    sequence++;
    const query = next(params);
    running.add(query);
    try {
      const value = await query;
      if (params.model === "ReminderLog" && params.action === "findFirst") reminderReads++;
      return value;
    } finally { running.delete(query); }
  });
  async function drainQueries() {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const before = sequence;
      await Promise.allSettled([...running]);
      await new Promise<void>(done => setImmediate(done));
      if (!running.size && before === sequence) return;
    }
    throw new Error("Background sale checks are still running.");
  }
  const app = new PC({ datasources: { db: { url: pg.prismaAppUrl } } });
  try {
    // ── Representative synthetic data (reusing the existing fictitious seeds; no real data) ──
    say("\n=== Representative synthetic data (fictitious) ===");
    const { seedDemoRich } = await import("@/lib/mcp/db/seed-demo-rich");
    await seedDemoRich(app).catch((e) => say("  (seedDemoRich note: " + (e as Error).message + ")"));
    const liveCount = await app.propertyTransaction.count({ where: { status: { in: ["active", "on_hold"] }, isDemo: false } });
    check("representative live pipeline seeded (fictitious)", liveCount > 0, `${liveCount} active/on_hold`);

    // ── Validate the reusable outcome-capture reader against a seeded sale ──
    say("\n=== Outcome-capture reader (reused for the createSaleFlow before/after) ===");
    const { FIC } = await import("@/lib/mcp/db/seed-canonical");
    const sample = await captureSaleOutcome(app, FIC.saleA1);
    check("captureSaleOutcome returns the full persisted-effect shape for a seeded sale", !!sample.id && !!sample.ownership && Array.isArray(sample.contacts) && typeof sample.milestones.total === "number" && Array.isArray(sample.intendedComms));
    say("  sample outcome (FIC.saleA1):\n" + JSON.stringify(sample, null, 2).split("\n").map((l) => "    " + l).join("\n"));

    // ── Exercise the REAL new-sale create flow (createSaleFlow) against the isolated env ──
    // This is the running-app regression for the 3E extraction: the SAME canonical flow the new-sale
    // wizard triggers (the UI action is now a thin requireSession→createSaleFlow wrapper), driven here
    // with a session-shaped actor for a seeded director — exactly how the MCP create_sale bridge drives
    // it. We capture the full persisted outcome and assert the canonical expectations (ownership,
    // milestones, reminders, contacts, billing, dedupe, forceCreate). Behaviour-preserving extraction
    // ⇒ these outcomes ARE the pre-extraction behaviour; the capture is the empirical before/after.
    say("\n=== New-sale create flow (createSaleFlow) against the isolated env ===");
    const { createSaleFlow } = await import("@/app/actions/transactions");
    type Sess = import("next-auth").Session;
    const director = { user: { id: FIC.userADirector, name: "Dana Alderney", email: "dana@alderney.example", role: "director", agencyId: FIC.agencyA, progressionBusinessId: null, progressionBusinessRole: null, canViewAllFiles: false } } as unknown as Sess;
    const addr = "7 Acceptance Grove, Alderford";
    const baseInput = {
      propertyAddress: addr, purchasePrice: 350000, tenure: "freehold" as const, purchaseType: "mortgage" as const, notes: null,
      progressedBy: "agent" as const,
      contacts: [
        { name: "Sam Seller", roleType: "vendor" as const, email: "sam-seller@fic.example", phone: "07700900100" },
        { name: "Bella Buyer", roleType: "purchaser" as const, email: "bella-buyer@fic.example" },
      ],
      vendorSolicitorFirmId: null, vendorSolicitorContactId: null, purchaserSolicitorFirmId: null, purchaserSolicitorContactId: null,
    };
    const created = await createSaleFlow(director, baseInput);
    const createdId = created && typeof created === "object" && "id" in created ? (created as { id: string }).id : null;
    check("createSaleFlow: a new self-managed sale is created (returns an id)", !!createdId, JSON.stringify(created).slice(0, 120));
    if (createdId) {
      const o = await captureSaleOutcome(app, createdId);
      check("create: ownership - agency file owned by the acting director, self-managed, no business", o.ownership.agencyId === FIC.agencyA && o.ownership.agentUserId === FIC.userADirector && o.ownership.serviceType === "self_managed" && o.ownership.progressionBusinessId === null);
      check("create: billing - agency self-managed file is NOT per-sale charged at add (no £5 stamp)", o.billing.businessPerSaleChargedAt === null);
      check("create: contacts - both principals persisted (vendor + purchaser)", o.contacts.length === 2 && o.contacts.some((c) => c.roleType === "vendor") && o.contacts.some((c) => c.roleType === "purchaser"));
      check("create: milestones initialised for freehold/mortgage", o.milestones.total > 0);
      check("create: reminders seeded (inline + engine)", o.reminders.reminderLogs > 0 || o.reminders.chaseTasks > 0);
      check("create: no external email fired (self-managed → no outsource intro; comms are internal only)", o.intendedComms.every((m) => m.type === "internal_note" || m.sentAt === null));
      say("  created-sale outcome:\n" + JSON.stringify(o, null, 2).split("\n").map((l) => "    " + l).join("\n"));
    }
    // DEDUPE through the real flow: the same address again returns the duplicate payload, no 2nd file.
    const dupTry = await createSaleFlow(director, baseInput);
    const normAddr = addr.toLowerCase().replace(/\s+/g, " ").trim();
    const countAtAddr = async (): Promise<number> => {
      const rows = await app.propertyTransaction.findMany({ where: { agencyId: FIC.agencyA }, select: { propertyAddress: true } });
      return rows.filter((r) => r.propertyAddress.toLowerCase().replace(/\s+/g, " ").trim() === normAddr).length;
    };
    check("create: re-creating the SAME address returns the duplicate payload, no second file", dupTry && typeof dupTry === "object" && "duplicate" in dupTry && (await countAtAddr()) === 1);
    // forceCreate: a legitimate forced duplicate DOES create a second file (behaviour preserved).
    const forced = await createSaleFlow(director, { ...baseInput, forceCreate: true });
    check("create: forceCreate makes a second file (legitimate forced duplicate preserved)", forced && typeof forced === "object" && "id" in forced && (await countAtAddr()) === 2);

    // ── MCP create_sale tool: atomic approval-consume + crash/retry + partial-setup reporting ──
    say("\n=== MCP create_sale (atomic approval; no double-create; partial-setup reporting) ===");
    const { McpPrisma } = await import("@/lib/mcp/db/canonical-client");
    const { Client } = await import("pg");
    const mcpDb = new McpPrisma(pg.mcpUrl);
    const admin = new Client({ connectionString: pg.superuserUrl });
    await admin.connect();
    try {
      await verifyPilotDrafts(admin, check);
      const { registerCanonicalSaleTools } = await import("@/lib/mcp/repo/canonical-sale");
      type H = (args: Record<string, unknown>) => Promise<{ content: Array<{ type: string; text: string }> }>;
      const saleHandlers = new Map<string, H>();
      registerCanonicalSaleTools({ registerTool: (n: string, _c: unknown, h: H) => saleHandlers.set(n, h) } as never, { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } }, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency" } as never, mcpDb, "https://local.example");
      const previewCreate = saleHandlers.get("preview_create_sale")!;
      const createSale = saleHandlers.get("create_sale")!;
      const txt = (r: { content: Array<{ type: string; text: string }> }) => r.content.map((c) => c.text).join("\n");
      const payloadOf = (r: { content: Array<{ type: string; text: string }> }): Record<string, unknown> => { try { return JSON.parse(r.content[r.content.length - 1].text) as Record<string, unknown>; } catch { return {}; } };
      const approve = async (ref: string) => { await admin.query(`UPDATE "McpApproval" SET status='approved', confirmed_at=now(), confirmed_by_user_id=$1 WHERE id=$2 AND status='proposed'`, [FIC.userADirector, ref]); };
      const fileCount = async (address: string): Promise<number> => {
        const rows = await app.propertyTransaction.findMany({ where: { agencyId: FIC.agencyA }, select: { propertyAddress: true } });
        const n = address.toLowerCase().replace(/\s+/g, " ").trim();
        return rows.filter((r) => r.propertyAddress.toLowerCase().replace(/\s+/g, " ").trim() === n).length;
      };
      const apprStatus = async (ref: string): Promise<string> => (await admin.query(`SELECT status FROM "McpApproval" WHERE id=$1`, [ref])).rows[0]?.status as string;

      // HAPPY PATH: preview → approve → create_sale ⇒ file + approval EXECUTED atomically, milestones seeded.
      const addrA = "21 Mcp Create Lane, Alderford";
      const argsA = { propertyAddress: addrA, purchasePrice: 425000, tenure: "freehold", purchaseType: "mortgage", vendorName: "Vic Vendor", vendorEmail: "vic@fic.example", vendorPhone: "07700900111", purchaserName: "Pat Purchaser", purchaserPhone: "07700900222" };
      const otherBuyer = { name: "Second Buyer", phone: "07700900444" };
      const repeated = await previewCreate({ ...argsA, additionalBuyers: [{ ...otherBuyer, phone: argsA.vendorPhone }] });
      check("create_sale: duplicate details across parties refused before approval", !payloadOf(repeated).approvalRef && /repeated/i.test(txt(repeated)));
      const joint = { ...argsA, additionalBuyers: [otherBuyer], additionalSellers: [{ name: "Second Seller" }] };
      const pvA = await previewCreate(joint);
      const refA = String(payloadOf(pvA).approvalRef ?? "");
      check("preview_create_sale: mints a bound approval + discloses no-charge self-managed billing", !!refA && /no per-sale charge/i.test(txt(pvA)));
      const unappr = await createSale({ ...joint, approvalRef: refA });
      check("create_sale: UNAPPROVED is refused - no file created, approval not executed", /Not created/i.test(txt(unappr)) && (await fileCount(addrA)) === 0 && (await apprStatus(refA)) === "proposed");
      await approve(refA);
      for (const key of ["vendorPhone", "purchaserPhone"] as const) {
        const changed = await createSale({ ...joint, [key]: "07700900333", approvalRef: refA });
        check(`create_sale: changed ${key} refused without consuming approval`,
          payloadOf(changed).created === false && (await fileCount(addrA)) === 0 && (await apprStatus(refA)) === "approved");
      }
      const missing = await createSale({ ...argsA, approvalRef: refA });
      check("create_sale: dropping joint parties refused", payloadOf(missing).created === false && (await fileCount(addrA)) === 0 && (await apprStatus(refA)) === "approved");
      const createdA = await createSale({ ...joint, approvalRef: refA });
      check("create_sale: APPROVED execute creates the sale (atomic: approval EXECUTED + exactly one file)", /Created the sale/i.test(txt(createdA)) && (await fileCount(addrA)) === 1 && (await apprStatus(refA)) === "executed");
      const saleAId = String(payloadOf(createdA).saleRef ?? "");
      if (saleAId) {
        const oA = await captureSaleOutcome(app, saleAId);
        check("create_sale: the created sale has milestones and both pairs of contacts", oA.milestones.total > 0 &&
          ["vendor","purchaser"].every(role => oA.contacts.filter(c => c.roleType === role).length === 2));
      }
      // REGRESSION (pounds->pence): £425,000 passed in pounds must persist as 42,500,000 PENCE,
      // NOT 425,000 (the bug that showed £425,000 as £4,250). Assert the PERSISTED value.
      if (saleAId) {
        const persistedPence = (await admin.query(`SELECT "purchasePrice" p FROM "PropertyTransaction" WHERE id=$1`, [saleAId])).rows[0]?.p as number;
        check("create_sale: £425,000 (pounds) persisted as 42,500,000 PENCE (pounds->pence conversion correct)", persistedPence === 42500000);
      }
      // RETRY same approval ⇒ already_executed, still ONE file (no double-create).
      const retryA = await createSale({ ...joint, approvalRef: refA });
      check("create_sale: retry of the SAME consumed approval does NOT create a second file (idempotent)", (await fileCount(addrA)) === 1 && /already carried out/i.test(txt(retryA)));

      if (saleAId) {
        const scope = { kind: "agency" as const, agencyIds: [FIC.agencyA], mcpFile: { id: FIC.userADirector, owners: null } };
        const { registerCanonicalStatusTools } = await import("@/lib/mcp/status-tools-canonical");
        const statusHandlers = new Map<string, H>();
        registerCanonicalStatusTools({ registerTool: (name: string, _: unknown, h: H) => statusHandlers.set(name, h) } as never,
          scope, { userId: FIC.userADirector, agency: FIC.agencyA, scopeKind: "agency", grantId: "local-status" }, mcpDb, "https://local.example");
        const preview = statusHandlers.get("preview_change_status")!;
        const execute = statusHandlers.get("change_status")!;
        const hold = { saleRef: saleAId, operation: "hold", reason: "Waiting for buyer", returnDate: "2099-01-09" };
        const resume = { saleRef: saleAId, operation: "resume" };
        const withdraw = { saleRef: saleAId, operation: "withdraw", withdrawalReason: "BUYER_WITHDREW" };
        const sale = () => app.propertyTransaction.findUniqueOrThrow({ where: { id: saleAId } });
        const ready = async (args: Record<string, unknown>) => {
          const result = await preview(args);
          const ref = String(payloadOf(result).approvalRef ?? "");
          if (!ref) throw new Error("Missing preview: " + txt(result));
          await approve(ref);
          return { ...args, approvalRef: ref };
        };
        check("status: rejects foreign sale and impossible return date", !payloadOf(await preview({ ...hold, saleRef: FIC.saleB1 })).approvalRef &&
          !payloadOf(await preview({ ...hold, returnDate: "2099-02-30" })).approvalRef);
        const holdRef = String(payloadOf(await preview(hold)).approvalRef ?? "");
        check("status: pending approval cannot change file", !!holdRef && payloadOf(await execute({ ...hold, approvalRef: holdRef })).executed === false &&
          (await sale()).status === "active");
        await approve(holdRef);
        const approvedHold = { ...hold, approvalRef: holdRef };
        check("status: approval binds exact reason", payloadOf(await execute({ ...approvedHold, reason: "Another reason" })).executed === false &&
          (await apprStatus(holdRef)) === "approved");
        const held = await execute(approvedHold);
        const period = await app.transactionHoldPeriod.findFirst({ where: { transactionId: saleAId, endedAt: null } });
        check("status: opens only one hold with return date, reason and approving user", payloadOf(held).executed === true &&
          (await sale()).status === "on_hold" && period?.reason === hold.reason && period.startedById === FIC.userADirector &&
          period.plannedEndAt?.toISOString().slice(0, 10) === hold.returnDate && (await apprStatus(holdRef)) === "executed");
        check("status: replay refused", payloadOf(await execute(approvedHold)).executed === false);
        const stale = await ready(resume);
        await app.propertyTransaction.update({ where: { id: saleAId }, data: { updatedAt: new Date("2026-12-25T09:30:00Z") } });
        check("status: changed state invalidates the preview", payloadOf(await execute(stale)).executed === false &&
          (await apprStatus(stale.approvalRef)) === "approved" && (await sale()).status === "on_hold");
        check("status: approved resume closes hold", payloadOf(await execute(await ready(resume))).executed === true &&
          (await sale()).status === "active" && !await app.transactionHoldPeriod.count({ where: { transactionId: saleAId, endedAt: null } }));
        const roundId = (await sale()).activeBuyerRoundId!;
        const rule = await app.reminderRule.create({ data: { name: "Status fixture", targetMilestoneCode: "PM9" } });
        const log = await app.reminderLog.create({ data: { transactionId: saleAId, buyerRoundId: roundId, reminderRuleId: rule.id, nextDueDate: new Date("2099-02-04") } });
        const getLog = () => app.reminderLog.findUniqueOrThrow({ where: { id: log.id } });
        const chain = await app.propertyChain.create({ data: { agencyId: FIC.agencyA } });
        const above = await app.chainLink.create({ data: { chainId: chain.id, position: 0, claimedByUserId: FIC.userBDirector } });
        const ourLink = await app.chainLink.create({ data: { chainId: chain.id, position: 1, transactionId: saleAId, claimedByUserId: FIC.userADirector } });
        const below = await app.chainLink.create({ data: { chainId: chain.id, position: 2, claimedByUserId: FIC.userBDirector } });
        await app.propertyTransaction.update({ where: { id: saleAId }, data: { chainLinkId: ourLink.id } });
        const steps = await app.milestoneCompletion.count({ where: { transactionId: saleAId } });
        check("status: withdrawal requires chain reason", !payloadOf(await preview({ saleRef: saleAId, operation: "withdraw" })).approvalRef);
        const disclosure = await preview(withdraw);
        check("status: preview discloses affected positions, hides neighbour details and states no delivery",
          /Delivery paused/.test(txt(disclosure)) && /3, 1/.test(txt(disclosure)) && !txt(disclosure).includes(FIC.emailBDirector));
        const changedChain = await ready(withdraw);
        await app.chainLink.update({ where: { id: above.id }, data: { claimedByUserId: null } });
        check("status: changed neighbour invalidates withdrawal", payloadOf(await execute(changedChain)).executed === false &&
          (await apprStatus(changedChain.approvalRef)) === "approved" && (await sale()).status === "active");
        await app.chainLink.update({ where: { id: above.id }, data: { claimedByUserId: FIC.userBDirector } });
        const withdrawn = await execute(await ready(withdraw));
        check("status: withdrawal retains milestones and round, cancels buyer reminders", payloadOf(withdrawn).executed === true &&
          (await sale()).status === "withdrawn" && (await sale()).activeBuyerRoundId === roundId && (await getLog()).status === "cancelled" &&
          (await app.milestoneCompletion.count({ where: { transactionId: saleAId } })) === steps && steps > 0);
        check("status: withdrawal snapshots and splits the chain with no queue entry to drain",
          !!(await app.buyerRound.findUniqueOrThrow({ where: { id: roundId } })).chainSnapshot &&
          (await app.chainLink.findUniqueOrThrow({ where: { id: below.id } })).chainId !== chain.id &&
          (await app.chainLink.findUniqueOrThrow({ where: { id: ourLink.id } })).withdrawalStatus === "WITHDRAWN" &&
          !await app.chainNotificationQueue.count({ where: { triggeringLinkId: ourLink.id } }));
        await app.propertyTransaction.update({ where: { id: saleAId }, data: { withdrawnAt: new Date(Date.now() - 86_400_000) } });
        const resumed = await execute(await ready(resume));
        const restarted = await getLog();
        check("status: same buyer returns, clock shifts by withdrawn gap, reconnect stays pending", payloadOf(resumed).executed === true &&
          (await sale()).activeBuyerRoundId === roundId && (await sale()).chainReconnectPending && (await sale()).status === "active" &&
          restarted.status === "active" && Math.abs(restarted.nextDueDate.getTime() - log.nextDueDate.getTime() - 86_400_000) < 30_000);
        await app.propertyTransaction.update({ where: { id: saleAId }, data: { chainLinkId: null, chainReconnectPending: false, exchangedAt: new Date() } });
        check("status: exchange blocks withdrawal", !payloadOf(await preview(withdraw)).approvalRef);
        await app.propertyTransaction.update({ where: { id: saleAId }, data: { exchangedAt: null } });
        const { changeStatusFlow } = await import("@/lib/services/sale-status");
        await changeStatusFlow({ user: director.user, scope }, { transactionId: saleAId, status: "on_hold", holdReason: "Ordinary hold" });
        check("status: ordinary hold writes the same period before relist", (await sale()).status === "on_hold" &&
          await app.transactionHoldPeriod.count({ where: { transactionId: saleAId, endedAt: null, reason: "Ordinary hold" } }) === 1);
        const previous = await app.contact.findFirstOrThrow({ where: { propertyTransactionId: saleAId, roleType: "purchaser" } });
        const until = new Date("2099-03-01T00:00:00Z");
        await app.propertyTransaction.update({ where: { id: saleAId }, data: {
          status: "on_hold", purchaserEmailsPaused: true, purchaserSolicitorEmailsPaused: true,
          purchaserSolicitorEmailsPausedUntil: until, buyerBrokerEmailsPaused: true,
          buyerBrokerEmailsPausedUntil: until, portalKeyDatesOverridePurchaser: false,
          vendorEmailsPaused: true, portalKeyDatesOverrideVendor: true,
          introCallVendorNotes: "Seller history", introCallVendorNotesAt: new Date("2026-01-12T10:00:00Z"),
          introCallVendorCompletedAt: new Date("2026-01-12T11:00:00Z"),
          introCallPurchaserNotes: "Previous buyer only", introCallPurchaserNotesAt: new Date("2026-02-04T09:15:00Z"),
        } });
        const { archivePurchaserNotes, saveSideNotes } = await import("@/lib/intro-call/notes");
        const { relistTransactionImpl } = await import("@/lib/services/relist-transaction");
        const priorNotes = await sale();
        let rolledBack = false;
        try {
          await app.$transaction(async db => {
            await archivePurchaserNotes(db, scope, saleAId, roundId);
            throw new Error("Synthetic failure after archive");
          });
        } catch (err) { rolledBack = (err as Error).message === "Synthetic failure after archive"; }
        check("relist: a later failure leaves no archive and keeps live notes", rolledBack &&
          (await sale()).introCallPurchaserNotes === "Previous buyer only" &&
          !await app.buyerRoundIntroArchive.findUnique({ where: { buyerRoundId: roundId } }));
        const relisted = await relistTransactionImpl({
          transactionId: saleAId, newBuyer: { name: "New Purchaser", email: "new-buyer@example.invalid" },
        }, { userId: FIC.userADirector, userName: "Director", agencyId: FIC.agencyA, scope });
        const fresh = await app.propertyTransaction.findUniqueOrThrow({ where: { id: saleAId } });
        check("relist: active buyer replaced and seller choices preserved", fresh.activeBuyerRoundId === relisted.newRoundId &&
          fresh.vendorEmailsPaused && fresh.portalKeyDatesOverrideVendor === true);
        const archived = await app.buyerRoundIntroArchive.findUniqueOrThrow({ where: { buyerRoundId: roundId } });
        check("relist: old purchaser notes and original timestamp are archived privately",
          archived.notes === "Previous buyer only" && archived.notesAt?.getTime() === priorNotes.introCallPurchaserNotesAt?.getTime() &&
          !await app.buyerRoundIntroArchive.findUnique({ where: { buyerRoundId: relisted.newRoundId } }));
        check("relist: no old purchaser notes or timestamp on live file, seller untouched",
          fresh.introCallPurchaserNotes === null && fresh.introCallPurchaserNotesAt === null &&
          fresh.introCallVendorNotes === "Seller history" && fresh.introCallVendorNotesAt?.getTime() === priorNotes.introCallVendorNotesAt?.getTime() &&
          fresh.introCallVendorCompletedAt?.getTime() === priorNotes.introCallVendorCompletedAt?.getTime());
        let staleDrawerRefused = false;
        try { await saveSideNotes(app, scope, saleAId, "purchaser", "Late old buyer autosave", roundId); }
        catch { staleDrawerRefused = true; }
        check("relist: an old drawer cannot autosave into a new buyer", staleDrawerRefused && (await sale()).introCallPurchaserNotes === null);
        await saveSideNotes(app, scope, saleAId, "purchaser", "New buyer history", relisted.newRoundId);
        check("relist: new buyer notes save independently", (await sale()).introCallPurchaserNotes === "New buyer history" &&
          (await app.buyerRoundIntroArchive.findUniqueOrThrow({ where: { buyerRoundId: roundId } })).notes === archived.notes);
        const archivePrivilege = await admin.query("SELECT has_table_privilege('tsp_mcp', '\"BuyerRoundIntroArchive\"', 'SELECT') AS allowed");
        check("relist: restricted MCP role has no archive read privilege", archivePrivilege.rows[0].allowed === false);
        // db push exercises the Prisma model. Check the actual deployment SQL too,
        // in a separate rolled-back schema on the same disposable server.
        await admin.query("BEGIN");
        try {
          await admin.query('CREATE SCHEMA archive_check; SET LOCAL search_path TO archive_check; CREATE TABLE "BuyerRound" (id TEXT PRIMARY KEY)');
          const { readFileSync } = await import("node:fs");
          await admin.query(readFileSync("prisma/migrations/20261230114500_private_buyer_round_introduction/migration.sql", "utf8"));
          const applied = await admin.query(`SELECT relrowsecurity AS locked,
            has_table_privilege('tsp_mcp', oid, 'SELECT') AS readable FROM pg_class
            WHERE oid = 'archive_check."BuyerRoundIntroArchive"'::regclass`);
          check("relist: migration enables row security without an MCP read grant",
            applied.rows[0].locked && !applied.rows[0].readable);
        } finally {
          await admin.query("ROLLBACK");
        }
        check("relist: six purchaser controls restored to defaults", !fresh.purchaserEmailsPaused &&
          !fresh.purchaserSolicitorEmailsPaused && !fresh.purchaserSolicitorEmailsPausedUntil &&
          !fresh.buyerBrokerEmailsPaused && !fresh.buyerBrokerEmailsPausedUntil && fresh.portalKeyDatesOverridePurchaser === null);
        const { canonicalContacts } = await import("@/lib/mcp/repo/canonical-detail");
        const { resolveRecipient } = await import("@/lib/mcp/comms/canonical-send");
        const list = await canonicalContacts(mcpDb, scope, saleAId);
        check("relist: MCP sees the new purchaser and both sellers only", list?.contacts.length === 3 &&
          list.contacts.some(c => c.ref === relisted.newContactId) && !list.contacts.some(c => c.ref === previous.id));
        check("relist: archived buyer unavailable as an email recipient", !(await resolveRecipient(mcpDb, scope, saleAId, previous.id)).ok);
        check("relist: new buyer available as a recipient", (await resolveRecipient(mcpDb, scope, saleAId, relisted.newContactId)).ok);
      }

      // PARTIAL SETUP: force the post-core seed (milestone init) to throw via a trigger, so the file is
      // created (approval consumed) but setup is INCOMPLETE ⇒ reported as such, needing MANUAL recovery.
      await admin.query(`CREATE OR REPLACE FUNCTION _acc_fail_mc() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected seed failure'; END $$;`);
      await admin.query(`DROP TRIGGER IF EXISTS _acc_fail_mc_trg ON "MilestoneCompletion"; CREATE TRIGGER _acc_fail_mc_trg BEFORE INSERT ON "MilestoneCompletion" FOR EACH ROW EXECUTE FUNCTION _acc_fail_mc();`);
      const addrP = "33 Partial Setup Road, Alderford";
      const argsP = { propertyAddress: addrP, tenure: "freehold", purchaseType: "mortgage", vendorName: "Paula Partial" };
      const pvP = await previewCreate(argsP);
      const refP = String(payloadOf(pvP).approvalRef ?? "");
      await approve(refP);
      const partial = await createSale({ ...argsP, approvalRef: refP });
      await admin.query(`DROP TRIGGER IF EXISTS _acc_fail_mc_trg ON "MilestoneCompletion";`).catch(() => {});
      check("create_sale: core committed but seed failed ⇒ reported CREATED-BUT-SETUP-INCOMPLETE (manual recovery), file exists, approval executed", /setup .* INCOMPLETE|setup \(milestones\/reminders\) was interrupted/i.test(txt(partial)) && (await fileCount(addrP)) === 1 && (await apprStatus(refP)) === "executed" && payloadOf(partial).setupComplete === false);

      // MANDATORY DUPLICATE at preview: re-previewing an existing address surfaces the duplicate (no approval).
      const dupPv = await previewCreate(argsA);
      check("preview_create_sale: an existing address is surfaced as a DUPLICATE (not silently created), no approval", /DUPLICATE/i.test(txt(dupPv)) && payloadOf(dupPv).duplicate === true);

      // Cross-owner conflict. A generic agency-wide result must never disclose a private file.
      {
        const restricted = await app.user.create({ data: { name: "Limited colleague", email: "limited-create@fic.example",
          agencyId: FIC.agencyA, role: "negotiator", canViewAllFiles: false, mcpEnabled: true } });
        const limited = new Map<string, H>();
        registerCanonicalSaleTools({ registerTool: (n: string, _c: unknown, h: H) => limited.set(n, h) } as never,
          { kind: "agency", agencyIds: [FIC.agencyA], mcpFile: { id: restricted.id, owners: [] } },
          { userId: restricted.id, agency: FIC.agencyA, scopeKind: "agency" } as never, mcpDb, "https://local.example");
        const hidden = await app.propertyTransaction.create({ data: {
          propertyAddress: "32 New Road, Alderford, AB1 2CD", agencyId: FIC.agencyA, agentUserId: FIC.userADirector,
          status: "active", purchasePrice: 54321000, serviceType: "self_managed", isDemo: false,
        } });
        const details = { propertyAddress: "32 New Road, AB12CD", tenure: "freehold", purchaseType: "mortgage", vendorName: "Test Seller" };
        const revealed = payloadOf(await previewCreate(details));
        check("create_sale: visible duplicate matches TSP even with different post town and postcode spacing",
          revealed.duplicateId === hidden.id && !revealed.approvalRef);
        const attempt = await limited.get("preview_create_sale")!(details);
        const ref = String(payloadOf(attempt).approvalRef ?? "");
        check("create_sale: limited preview never identifies another colleague's file", !!ref && !txt(attempt).includes(hidden.id));
        const override = await limited.get("preview_create_sale")!({ ...details, confirmDuplicate: true });
        check("create_sale: confirming a duplicate requires a visible match", !payloadOf(override).approvalRef && !txt(override).includes(hidden.id));
        await admin.query(`UPDATE "McpApproval" SET status='approved', confirmed_at=now(), confirmed_by_user_id=$1 WHERE id=$2 AND status='proposed'`, [restricted.id, ref]);
        const conflict = await limited.get("create_sale")!({ ...details, approvalRef: ref });
        check("create_sale: agency conflict is neutral and leaves the approval unused",
          JSON.stringify(payloadOf(conflict)) === '{"created":false}' && ![hidden.id, "54321000", "Alderford"].some(s => txt(conflict).includes(s)) &&
          (await apprStatus(ref)) === "approved" && (await fileCount(details.propertyAddress)) === 0);
        const deliberate = { ...details, propertyAddress: "32 New Road, AB1 2CD", confirmDuplicate: true };
        const yes = String(payloadOf(await previewCreate(deliberate)).approvalRef ?? "");
        await approve(yes);
        const second = await createSale({ ...deliberate, approvalRef: yes });
        check("create_sale: one explicitly reviewed visible match permits a separate file",
          payloadOf(second).created === true && (await apprStatus(yes)) === "executed" && (await fileCount(deliberate.propertyAddress)) === 1);
        const repeat = await createSale({ ...deliberate, approvalRef: yes });
        check("create_sale: replay cannot guess an existing sale reference from an address",
          !payloadOf(repeat).saleRef && (await fileCount(deliberate.propertyAddress)) === 1);
        await app.propertyTransaction.update({ where: { id: String(payloadOf(second).saleRef) }, data: { status: "completed" } });
        const forced = { ...details, confirmDuplicate: true };
        const agreed = String(payloadOf(await previewCreate(forced)).approvalRef ?? "");
        await approve(agreed);
        await app.propertyTransaction.create({ data: { agencyId: FIC.agencyA, propertyAddress: "32 New Road, AB1 2CD",
          agentUserId: FIC.userADirector, status: "active", serviceType: "self_managed", isDemo: false } });
        const stale = await createSale({ ...forced, approvalRef: agreed });
        check("create_sale: a second match invalidates a deliberate duplicate even under the address lock",
          payloadOf(stale).created === false && (await apprStatus(agreed)) === "approved" && (await fileCount(details.propertyAddress)) === 0);
      }

      // ── OUTSOURCED / external-business create (£5-at-add + intro email under the held seam) ──
      // A progression-business OWNER creates a file FOR a client agency. The £5 per-sale charge is a DB
      // record co-committed with the file (no Stripe here); the white-labelled intro email is HELD on
      // this (intercept) environment and NEVER enqueued/sent. Same createSaleFlow + coreTxHook.
      say("\n=== MCP create_sale (OUTSOURCED / external-business: £5-at-add once + intro HELD) ===");
      const extBizId = "acc-extbiz", clientAg = "acc-client-agency", ownerU = "acc-biz-owner";
      // The platform (TSP) ProgressionBusiness row — the fallback identity for null-business files;
      // production seeds it in the Phase 1 migration. isTspBusiness()/getTspBusiness() need it present.
      if ((await app.progressionBusiness.count({ where: { isTsp: true } })) === 0) {
        await app.progressionBusiness.create({ data: { id: "acc-tsp-biz", name: "The Sales Progressor", isTsp: true } }).catch(() => {});
      }
      await app.progressionBusiness.create({ data: { id: extBizId, name: "Acceptance Progression Co", isTsp: false } }).catch(() => {});
      await app.agency.create({ data: { id: clientAg, name: "Client Agency (acceptance)" } }).catch(() => {});
      await app.user.create({ data: { id: ownerU, name: "Olive Owner", email: "olive-owner@acc.example", role: "sales_progressor", progressionBusinessId: extBizId, progressionBusinessRole: "owner" } }).catch(() => {});
      await app.user.create({ data: { id: "acc-client-dir", name: "Dennis Client", email: "dennis-client@acc.example", role: "director", agencyId: clientAg } }).catch(() => {});
      await app.progressionBusinessClient.create({ data: { id: "acc-pbc", progressionBusinessId: extBizId, agencyId: clientAg, feeModel: { type: "flat", pence: 15000 }, provisionedByBusiness: true } }).catch(() => {});

      // Register the sale tools under the BUSINESS scope + the owner identity.
      const bizHandlers = new Map<string, H>();
      registerCanonicalSaleTools({ registerTool: (n: string, _c: unknown, h: H) => bizHandlers.set(n, h) } as never, { kind: "business", businessId: extBizId, mcpFile: { id: ownerU, owners: null } } as never, { userId: ownerU, agency: null, scopeKind: "business" } as never, mcpDb, "https://local.example");
      const previewBiz = bizHandlers.get("preview_create_sale")!;
      const createBiz = bizHandlers.get("create_sale")!;
      const chargedCount = async (address: string): Promise<number> => {
        const rows = await app.propertyTransaction.findMany({ where: { agencyId: clientAg }, select: { propertyAddress: true, businessPerSaleChargedAt: true } });
        const n = address.toLowerCase().replace(/\s+/g, " ").trim();
        return rows.filter((r) => r.propertyAddress.toLowerCase().replace(/\s+/g, " ").trim() === n && r.businessPerSaleChargedAt !== null).length;
      };
      const clientFileCount = async (address: string): Promise<number> => {
        const rows = await app.propertyTransaction.findMany({ where: { agencyId: clientAg }, select: { propertyAddress: true } });
        const n = address.toLowerCase().replace(/\s+/g, " ").trim();
        return rows.filter((r) => r.propertyAddress.toLowerCase().replace(/\s+/g, " ").trim() === n).length;
      };

      const addrO = "9 Outsourced Terrace, Clientville";
      const argsO = { propertyAddress: addrO, purchasePrice: 612500, tenure: "freehold", purchaseType: "mortgage", clientAgencyId: clientAg, vendorName: "Vera Vendor", vendorEmail: "vera@acc.example", purchaserName: "Peter Purchaser", purchaserEmail: "peter@acc.example" };
      const pvO = await previewBiz(argsO);
      const refO = String(payloadOf(pvO).approvalRef ?? "");
      check("preview_create_sale (outsourced): discloses the £5-at-add + intro HELD, mints an approval", !!refO && /£5 per-sale/i.test(txt(pvO)) && /HELD/i.test(txt(pvO)));
      // UNAPPROVED refused — no file, no charge, approval still proposed.
      const unapprO = await createBiz({ ...argsO, approvalRef: refO });
      check("create_sale (outsourced): UNAPPROVED refused, no file, no £5 charge", /Not created/i.test(txt(unapprO)) && (await clientFileCount(addrO)) === 0 && (await chargedCount(addrO)) === 0 && (await apprStatus(refO)) === "proposed");
      await approve(refO);
      const createdO = await createBiz({ ...argsO, approvalRef: refO });
      check("create_sale (outsourced): APPROVED execute creates ONE file + records the £5 EXACTLY ONCE (atomic)", /Created the sale/i.test(txt(createdO)) && (await clientFileCount(addrO)) === 1 && (await chargedCount(addrO)) === 1 && (await apprStatus(refO)) === "executed");
      check("create_sale (outsourced): the response reports the intro email HELD (never 'sent')", payloadOf(createdO).introHeld === true && payloadOf(createdO).introSent === false && /HELD/i.test(txt(createdO)));
      const saleOId = String(payloadOf(createdO).saleRef ?? "");
      if (saleOId) {
        const oO = await captureSaleOutcome(app, saleOId);
        check("create_sale (outsourced): file owned by the CLIENT agency, tagged to the business, serviceType outsourced", oO.ownership.agencyId === clientAg && oO.ownership.progressionBusinessId === extBizId && oO.ownership.serviceType === "outsourced");
        check("create_sale (outsourced): the £5 stamp (businessPerSaleChargedAt) is present on the file", oO.billing.businessPerSaleChargedAt !== null);
        // REGRESSION (pounds->pence) on the OUTSOURCED path too: £612,500 -> 61,250,000 pence.
        const persistedPenceO = (await admin.query(`SELECT "purchasePrice" p FROM "PropertyTransaction" WHERE id=$1`, [saleOId])).rows[0]?.p as number;
        check("create_sale (outsourced): £612,500 (pounds) persisted as 61,250,000 PENCE", persistedPenceO === 61250000);
      }
      // Intro email is HELD: no OutboundEmailQueue row was enqueued under interception (suppressed).
      const queuedIntro = (await admin.query(`SELECT count(*)::int n FROM "OutboundEmailQueue" WHERE "sourceId" LIKE $1`, [`${saleOId}:%`])).rows[0]?.n as number ?? 0;
      check("create_sale (outsourced): intro email was NOT enqueued (held under interception; drain can never send it)", queuedIntro === 0);
      // RETRY same approval ⇒ no second file, no second £5 charge (idempotent).
      const retryO = await createBiz({ ...argsO, approvalRef: refO });
      check("create_sale (outsourced): retry of the SAME approval does NOT create a second file or a second £5 charge", (await clientFileCount(addrO)) === 1 && (await chargedCount(addrO)) === 1 && /already carried out/i.test(txt(retryO)));
      // DUPLICATE at preview for the client agency: an existing address is surfaced, not silently charged again.
      const dupO = await previewBiz(argsO);
      check("preview_create_sale (outsourced): an existing client-agency address is surfaced as a DUPLICATE (no approval, no charge)", /DUPLICATE/i.test(txt(dupO)) && payloadOf(dupO).duplicate === true);

      // Cleanup.
      await admin.query(`DELETE FROM "McpApproval" WHERE action='create_sale'`).catch(() => {});
      await admin.query(`DROP FUNCTION IF EXISTS _acc_fail_mc() CASCADE`).catch(() => {});
    } finally {
      await admin.end();
      await mcpDb.end();
    }

    await drainQueries();
    check("Background reminder queries finish before closing the local database", reminderReads > 0 && !running.size);
    say(`\n${failures === 0 ? "LOCAL ACCEPTANCE ENVIRONMENT READY + new-sale create flow + MCP create_sale verified (isolated, external side-effects off)" : `${failures} CHECK(S) FAILED`}`);
  } finally {
    try {
      // App services also use the process-wide Prisma client. Close both pools
      // before stopping the isolated cluster, including after a rejected draft.
      try { await drainQueries(); } finally { await Promise.all([app.$disconnect(), prisma.$disconnect()]); }
    } finally {
      await pg.stop();
    }
  }
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((err) => { process.stderr.write(`local-acceptance fatal: ${(err as Error).stack ?? err}\n`); process.exit(1); });
