import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import type { Session } from "next-auth";

test.skip(process.env.HUB_CANONICAL_AUDIT !== "1", "Uses the disposable Hub database");

test("client portfolio roles and agency Files collection reconcile against disposable Postgres", async () => {
  test.setTimeout(90_000);
  const database = new URL(process.env.DATABASE_URL ?? "");
  expect(database.hostname).toBe("127.0.0.1");
  expect(database.pathname).toBe("/sp_e2e");
  // This test exercises the real server services in-process against the disposable
  // DB. Some transitively import `server-only` (hub-client-portfolio → progression-
  // clients → client-agent-invite → lib/email → bucket-toggles), whose guard throws
  // at require-time outside a React Server Component runtime. Neutralise it here by
  // pre-seeding the module cache with an empty export — the real RSC app and the
  // production build enforce the boundary normally; this only unblocks the in-process
  // test import (correcting the test's import strategy, not the product code).
  const serverOnlyPath = require.resolve("server-only");
  require.cache[serverOnlyPath] = { id: serverOnlyPath, filename: serverOnlyPath, loaded: true, exports: {}, children: [], paths: [] } as unknown as NodeModule;
  const { prisma } = require("../lib/prisma") as typeof import("../lib/prisma");
  const { getFutureGlassClientPortfolio } = require("../lib/services/hub-client-portfolio") as typeof import("../lib/services/hub-client-portfolio");
  const { listTransactions } = require("../lib/services/transactions") as typeof import("../lib/services/transactions");
  const { getAccessScope } = require("../lib/security/access-scope") as typeof import("../lib/security/access-scope");
  const unique = randomUUID();
  const director = await prisma.user.findFirstOrThrow({
    where: { email: "alex@hartwellpartners.co.uk", agencyId: { not: null } },
    select: { agencyId: true },
  });
  const agencyId = director.agencyId!;
  const [business, other] = await prisma.$transaction([
    prisma.progressionBusiness.create({ data: { name: `Portfolio ${unique}` } }),
    prisma.progressionBusiness.create({ data: { name: `Other portfolio ${unique}` } }),
  ]);
  const businesses = [business.id, other.id];
  const originalFlag = process.env.PROGRESSION_BUSINESSES_ENABLED;
  process.env.PROGRESSION_BUSINESSES_ENABLED = "true";
  try {
    const [owner, member] = await Promise.all((["owner", "progressor"] as const).map((role) =>
      prisma.user.create({ data: { name: role, email: `${role}-${unique}@fixture.invalid`, role: "sales_progressor",
        progressionBusinessId: business.id, progressionBusinessRole: role, canViewAllFiles: true } })));
    await prisma.progressionBusinessClient.create({ data: { agencyId, progressionBusinessId: business.id, feeModel: { type: "flat", pence: 20000 } } });
    const sale = { agencyId, progressionBusinessId: business.id, purchasePrice: 25_000_000 };
    const [active, priceMissing] = await prisma.$transaction([
      prisma.propertyTransaction.create({ data: { ...sale, propertyAddress: `${unique} active` } }),
      prisma.propertyTransaction.create({ data: { ...sale, propertyAddress: `${unique} missing price`, purchasePrice: null } }),
      prisma.propertyTransaction.create({ data: { ...sale, propertyAddress: `${unique} demo`, isDemo: true } }),
      prisma.propertyTransaction.create({ data: { ...sale, propertyAddress: `${unique} completed`, status: "completed" } }),
      prisma.propertyTransaction.create({ data: { ...sale, propertyAddress: `${unique} foreign`, progressionBusinessId: other.id } }),
    ]);
    for (const user of [owner, member]) {
      const session = { user } as unknown as Session;
      const visibility = { agencyId, userId: user.id, businessId: business.id, seeAll: true, firmName: null };
      const isOwner = user.id === owner.id;
      const portfolio = await getFutureGlassClientPortfolio(session, visibility);
      expect(portfolio?.rows).toHaveLength(1);
      const row = portfolio!.rows[0];
      expect(row).toMatchObject({ agencyId, activeSales: 2, pricedSales: 1, pipelinePence: 25_000_000 });
      if (isOwner) expect(row.fee).toEqual({ kind: "estimated", pence: 40000, calculatedSales: 2 });
      else expect(row).not.toHaveProperty("fee");
      const filteredAgency = new URL(row.filesHref, "http://localhost").searchParams.get("clientAgency")!;
      const files = await listTransactions("", undefined, undefined, getAccessScope(session), { agencyId: filteredAgency, showFees: isOwner });
      expect(files.map(({ id }) => id).sort()).toEqual([active.id, priceMissing.id].sort());
    }
    const own = { user: { ...member, canViewAllFiles: false } } as unknown as Session;
    expect(await getFutureGlassClientPortfolio(own, { agencyId, userId: member.id, firmName: null, seeAll: false })).toBeNull();
  } finally {
    if (originalFlag == null) delete process.env.PROGRESSION_BUSINESSES_ENABLED;
    else process.env.PROGRESSION_BUSINESSES_ENABLED = originalFlag;
    await prisma.propertyTransaction.deleteMany({ where: { progressionBusinessId: { in: businesses } } });
    await prisma.progressionBusinessClient.deleteMany({ where: { progressionBusinessId: { in: businesses } } });
    await prisma.user.deleteMany({ where: { progressionBusinessId: { in: businesses } } });
    await prisma.progressionBusiness.deleteMany({ where: { id: { in: businesses } } });
  }
});
