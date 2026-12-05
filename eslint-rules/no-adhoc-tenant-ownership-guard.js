/**
 * ESLint rule: no-adhoc-tenant-ownership-guard  (Law 7 — PREPARED, NOT YET WIRED)
 *
 * Flags the narrow, genuinely-risky shape Law 7 warns about: a single-record
 * Prisma operation whose `where` pins a specific record BY ID and ALSO scopes
 * it with an inline `agencyId: <...>.user.agencyId`.
 *
 *   prisma.user.findFirst({ where: { id: userId, agencyId: session.user.agencyId } })
 *   db.propertyTransaction.update({ where: { id, agencyId: session.user.agencyId }, data })
 *
 * Why this is the real target (and a blanket `agencyId: session.user.agencyId`
 * ban is NOT): for an internal-staff caller `session.user.agencyId` is `null`,
 * so the guard silently matches the wrong set (or nothing) — a correctness/
 * ownership bug. `scopeOwnershipWhere(scope, id)` from
 * `@/lib/security/access-scope.ts` encodes the correct guard for all five
 * access scopes.
 *
 * Deliberately NOT flagged (legitimate agency behaviour):
 *   - create/update `data` payloads writing the agency's own id
 *   - list queries scoped only by agencyId (no record id)
 *   - compound-unique keys (`where: { agencyId_solicitorFirmId: {...} }`)
 *   - queries already using scopeOwnershipWhere / scopeTransactionWhere
 *
 * Target ops: findFirst, findUnique, findUniqueOrThrow, findFirstOrThrow,
 * update, delete, updateMany, deleteMany.
 */

"use strict";

const TARGET_METHODS = new Set([
  "findFirst",
  "findUnique",
  "findUniqueOrThrow",
  "findFirstOrThrow",
  "update",
  "delete",
  "updateMany",
  "deleteMany",
]);

// A record's OWN primary-key field — Prisma's `@id`, conventionally named `id`.
// Deliberately NOT other `*Id` keys: `where: { solicitorFirmId, agencyId }` is a
// legitimate agency-scoped lookup of a RELATION, not an ownership guard on the
// record's own identity, and must not be flagged (that was a false positive).
function isRecordIdKey(name) {
  return name === "id";
}

function keyName(prop) {
  if (!prop || prop.type !== "Property" || prop.computed) return null;
  if (prop.key.type === "Identifier") return prop.key.name;
  if (prop.key.type === "Literal") return String(prop.key.value);
  return null;
}

// Matches `<something>.user.agencyId` (session.user.agencyId, ctx.session.user.agencyId, …).
function isSessionAgencyId(value) {
  if (!value || value.type !== "MemberExpression") return false;
  if (value.property?.name !== "agencyId") return false;
  const obj = value.object;
  return obj && obj.type === "MemberExpression" && obj.property?.name === "user";
}

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow ad-hoc single-record ownership guards that pin a record by id AND scope with inline session agencyId; use scopeOwnershipWhere from @/lib/security/access-scope.",
    },
    messages: {
      adhocGuard:
        "Ad-hoc tenant ownership guard: `where` pins a record by id and scopes with inline `agencyId: …user.agencyId`, which breaks for internal staff (agencyId = null). Use scopeOwnershipWhere(scope, id) from @/lib/security/access-scope.",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const callee = node.callee;
        if (!callee || callee.type !== "MemberExpression") return;
        if (!TARGET_METHODS.has(callee.property?.name)) return;

        const arg0 = node.arguments?.[0];
        if (!arg0 || arg0.type !== "ObjectExpression") return;

        const whereProp = arg0.properties.find(
          (p) => keyName(p) === "where" && p.value && p.value.type === "ObjectExpression"
        );
        if (!whereProp) return;

        const whereProps = whereProp.value.properties;
        let hasRecordId = false;
        let hasSessionAgency = false;
        for (const p of whereProps) {
          const k = keyName(p);
          if (isRecordIdKey(k)) hasRecordId = true;
          if (k === "agencyId" && isSessionAgencyId(p.value)) hasSessionAgency = true;
        }

        if (hasRecordId && hasSessionAgency) {
          context.report({ node: whereProp.value, messageId: "adhocGuard" });
        }
      },
    };
  },
};
