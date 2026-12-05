/**
 * @jest-environment node
 *
 * RuleTester unit tests for the PREPARED (not-yet-wired) Law 7 safeguard
 * `no-adhoc-tenant-ownership-guard`. Proves the rule catches the genuinely
 * unsafe shape (id + inline session agencyId) WITHOUT flagging legitimate
 * agency-specific behaviour (creates, agency-scoped lists, compound keys,
 * helper usage). Self-contained — does not lint the repo.
 */

/* eslint-disable @typescript-eslint/no-var-requires */
const { RuleTester } = require("eslint");
const rule = require("../../eslint-rules/no-adhoc-tenant-ownership-guard");

const ruleTester = new RuleTester({
  parser: require.resolve("@typescript-eslint/parser"),
  parserOptions: { ecmaVersion: 2022, sourceType: "module" },
});

// RuleTester.run() registers its own describe/it blocks via jest's globals,
// so it must be called at module top level (not nested inside a test()).
ruleTester.run("no-adhoc-tenant-ownership-guard", rule, {
  valid: [
    // create payload writing the agency's own id (not a `where` guard)
    { code: `prisma.broker.create({ data: { agencyId: session.user.agencyId, brokerFirmId } });` },
    // list scoped only by agencyId (no record id) — the agency access model
    { code: `prisma.partner.findMany({ where: { agencyId: session.user.agencyId } });` },
    // compound-unique key (agency settings) — agencyId nested, no flat record id
    {
      code: `prisma.agencyRecommendedSolicitor.upsert({ where: { agencyId_solicitorFirmId: { agencyId: session.user.agencyId, solicitorFirmId } }, create: {}, update: {} });`,
    },
    // already using the canonical helper
    { code: `prisma.propertyTransaction.findFirst({ where: scopeOwnershipWhere(scope, id) });` },
    // record id without inline session agencyId (a different concern, not this rule)
    { code: `prisma.user.findFirst({ where: { id: userId } });` },
    // non-targeted method
    { code: `prisma.user.count({ where: { id: userId, agencyId: session.user.agencyId } });` },
    // foreign-key-scoped relation lookup (NOT an own-id ownership guard) — legit
    { code: `prisma.agencyRecommendedSolicitor.findFirst({ where: { solicitorFirmId: id, agencyId: session.user.agencyId } });` },
  ],
  invalid: [
    {
      code: `prisma.user.findFirst({ where: { id: userId, agencyId: session.user.agencyId }, select: { id: true } });`,
      errors: [{ messageId: "adhocGuard" }],
    },
    {
      code: `db.propertyTransaction.update({ where: { id: transactionId, agencyId: session.user.agencyId }, data: {} });`,
      errors: [{ messageId: "adhocGuard" }],
    },
    {
      code: `prisma.draft.findUnique({ where: { id: draftId, agencyId: session.user.agencyId } });`,
      errors: [{ messageId: "adhocGuard" }],
    },
    {
      // nested session path still matches (ctx.session.user.agencyId)
      code: `prisma.user.delete({ where: { id, agencyId: ctx.session.user.agencyId } });`,
      errors: [{ messageId: "adhocGuard" }],
    },
    {
      // non-null assertion on the session (session!.user.agencyId) still matches
      code: `prisma.user.findFirst({ where: { id, agencyId: session!.user.agencyId } });`,
      errors: [{ messageId: "adhocGuard" }],
    },
  ],
});
