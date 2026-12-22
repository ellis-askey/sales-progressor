/**
 * @jest-environment node
 *
 * Linking a SECOND of your own files into a new-sale chain must land it where you
 * placed it relative to your sale — NOT at the far top/bottom of the whole chain.
 *
 * Bug (Jo Saunders, Dec 2026): a chain with two of your own files reorders. Root
 * cause: the new-sale flow self-links own files with context {kind:"spine",
 * direction}, and applySelfLinkOwnSale's spine path inserts at position 0 (above)
 * or max+1 (below) — i.e. the chain extremity — ignoring where the file sits
 * relative to the originator. The fix anchors the insert to the originator link
 * ({kind:"between"}), so the file lands adjacent to your sale.
 *
 * This reproduces both at the applyCreateChainV2 + applySelfLinkOwnSale level with
 * a faithful in-memory tx (the position math is pure; no DB needed).
 */

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@/lib/prisma", () => ({ prisma: {} }));

import { applyCreateChainV2, applySelfLinkOwnSale } from "@/lib/services/chains";

type Link = {
  id: string; chainId: string; branchKey: string; position: number;
  transactionId: string | null; stubPropertyAddress: string | null; forkFromLinkId: string | null;
};

// Minimal faithful fake of the Prisma tx client for the chain create + plain
// self-link paths (no cross-chain merge). Models ChainLink rows in an array.
function makeTx(ownFileIds: Set<string>) {
  let seq = 0;
  const links: Link[] = [];
  const matchWhere = (l: Link, w: any) =>
    (w.chainId === undefined || l.chainId === w.chainId) &&
    (w.branchKey === undefined || (l.branchKey ?? "") === w.branchKey) &&
    (w.id === undefined || l.id === w.id) &&
    (w.position === undefined || (w.position.gte === undefined ? l.position === w.position : l.position >= w.position.gte));
  const sortBy = (arr: Link[], orderBy: any) => {
    if (!orderBy) return arr;
    const dir = orderBy.position === "desc" ? -1 : 1;
    return [...arr].sort((a, b) => (a.position - b.position) * dir);
  };
  const tx: any = {
    propertyChain: { create: async () => ({ id: `chain-${++seq}` }), delete: async () => ({}) },
    chainNotificationQueue: { updateMany: async () => ({ count: 0 }) },
    propertyTransaction: {
      findFirst: async ({ where }: any) =>
        ownFileIds.has(where.id)
          ? { id: where.id, chainLinkId: null, chainLink: null } // standalone own file (no existing chain)
          : { id: where.id, chainLinkId: null, chainLink: null },
      update: async () => ({}),
      count: async () => 0,
    },
    chainLink: {
      create: async ({ data }: any) => {
        const l: Link = {
          id: `L${++seq}`, chainId: data.chainId, branchKey: data.branchKey ?? "",
          position: data.position, transactionId: data.transactionId ?? null,
          stubPropertyAddress: data.stubPropertyAddress ?? null, forkFromLinkId: data.forkFromLinkId ?? null,
        };
        links.push(l); return l;
      },
      findMany: async ({ where, orderBy }: any) => sortBy(links.filter((l) => matchWhere(l, where ?? {})), orderBy),
      findFirst: async ({ where }: any) => links.find((l) => matchWhere(l, where ?? {})) ?? null,
      update: async ({ where, data }: any) => {
        const l = links.find((x) => x.id === where.id)!;
        Object.assign(l, data); return l;
      },
      updateMany: async () => ({ count: 0 }),
    },
  };
  return { tx, links };
}

// Build the chain top->bottom as addresses, by current positions.
function ladder(links: Link[], originatorTxId: string, ownFileTxId: string): string[] {
  return [...links].sort((a, b) => a.position - b.position).map((l) =>
    l.transactionId === originatorTxId ? "94 Whitmore (your sale)"
      : l.transactionId === ownFileTxId ? "15 Iris (your 2nd file)"
      : l.stubPropertyAddress ?? "?");
}

const ORIG = "tx-whitmore";
const IRIS = "tx-iris";
const baseStubs = [
  { direction: "above" as const, stubPropertyAddress: "Hartsgrove", stubAgencyName: "A" },
  { direction: "below" as const, stubPropertyAddress: "Green Tops", stubAgencyName: "B" },
];

describe("own-file placement in a new-sale chain", () => {
  it("BUG: spine/below drops the 2nd own file at the chain BOTTOM (below Green Tops)", async () => {
    const { tx, links } = makeTx(new Set([IRIS]));
    const chainId = await applyCreateChainV2(tx, { transactionId: ORIG, agencyId: "ag", userId: "u", stubs: baseStubs });
    const r = await applySelfLinkOwnSale(tx, { chainId, userId: "u", transactionId: IRIS, context: { kind: "spine", direction: "below" } });
    expect(r.ok).toBe(true);
    const order = ladder(links, ORIG, IRIS);
    expect(order).toEqual([
      "Hartsgrove",
      "94 Whitmore (your sale)",
      "Green Tops",
      "15 Iris (your 2nd file)", // <-- WRONG: at the very bottom, not next to the sale
    ]);
  });

  it("FIX: between/below anchored to the originator lands it directly below your sale", async () => {
    const { tx, links } = makeTx(new Set([IRIS]));
    const chainId = await applyCreateChainV2(tx, { transactionId: ORIG, agencyId: "ag", userId: "u", stubs: baseStubs });
    const originatorLink = links.find((l) => l.transactionId === ORIG)!;
    const r = await applySelfLinkOwnSale(tx, {
      chainId, userId: "u", transactionId: IRIS,
      context: { kind: "between", anchorLinkId: originatorLink.id, placement: "below" },
    });
    expect(r.ok).toBe(true);
    const order = ladder(links, ORIG, IRIS);
    expect(order).toEqual([
      "Hartsgrove",
      "94 Whitmore (your sale)",
      "15 Iris (your 2nd file)", // <-- CORRECT: directly below the sale, above Green Tops
      "Green Tops",
    ]);
  });
});
