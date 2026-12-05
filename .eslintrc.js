/** @type {import('eslint').Linter.Config} */
module.exports = {
  extends: ["next/core-web-vitals"],
  plugins: ["local-rules"],
  // Archived scripts are frozen deletion-candidates (Law 15) — not maintained,
  // so they don't need to satisfy current lint rules.
  ignorePatterns: ["scripts/_archive/**"],
  rules: {
    // Prevent mutating the append-only AdminAuditLog table directly via Prisma.
    // All writes must go through recordAdminAction() in lib/command/audit/write.ts.
    "local-rules/no-admin-audit-mutation": "error",

    // Prevent importing command centre internals from outside app/command or lib/command.
    "local-rules/no-command-import-outside": "warn",

    // Prevent the "Hi Mr," bug: naive first-token name extraction.
    // Reach for extractFirstName from @/lib/contacts/displayName instead.
    "local-rules/no-naive-name-split": "error",

    // Law 7: ban ad-hoc single-record ownership guards that pin a record by id
    // AND scope with inline session agencyId (breaks for internal staff whose
    // agencyId is null). Use scopeOwnershipWhere from @/lib/security/access-scope.
    "local-rules/no-adhoc-tenant-ownership-guard": "error",
  },
  overrides: [
    {
      // no-naive-name-split is off for throwaway /dev prototypes and for the
      // vendored uiarc.dev kit files (marked `// Verbatim. /dev gallery only.`,
      // `@ts-nocheck`) — not production code, and editing vendored files would
      // diverge them from source. Narrowly scoped to THIS rule only.
      files: [
        "app/dev/**",
        "components/arc/chat-thread/**",
        "components/arc/blocks/changelog-feed/**",
      ],
      rules: { "local-rules/no-naive-name-split": "off" },
    },
    {
      // Pre-existing own-id ownership guards reviewed under the 2026-12-05 Law 7
      // audit and verified functionally safe TODAY: every one is on a
      // director/negotiator-gated route, so the caller always has an agencyId and
      // the inline `agencyId` cannot widen to another agency (worst case it is a
      // correctness bug for internal staff, which these agency-only routes never
      // serve). Grandfathered to `warn` (visible, non-blocking) rather than
      // edited — explicitly left in place. New violations ELSEWHERE still fail at
      // `error`. Revisit via scopeOwnershipWhere migration in a later pass.
      files: [
        "app/api/agent/team/*/route.ts",
        "app/api/agent/team/*/photo/route.ts",
        "app/api/agent/verified-emails/domain/*/check/route.ts",
        "app/actions/manual-tasks.ts",
        "app/actions/transactions.ts",
        "app/actions/invite-director.ts",
        "app/actions/invite-negotiator.ts",
      ],
      rules: { "local-rules/no-adhoc-tenant-ownership-guard": "warn" },
    },
  ],
};
