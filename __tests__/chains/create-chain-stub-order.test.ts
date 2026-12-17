/**
 * @jest-environment node
 *
 * applyCreateChainV2 must persist chain stubs in the SAME order the agent built
 * them in the new-sale rail (ChainSection) and sees in the companion map
 * (ChainBuildMap). The stub arrays are nearest-first: aboveStubs[0] is the sale
 * directly above the originator, belowStubs[0] the sale directly below.
 *
 * position 0 = top of the chain; displayChainPosition renders #1 at the bottom.
 * So, top -> bottom, the saved order must be:
 *   aboveStubs[last] ... aboveStubs[0], originator, belowStubs[0] ... belowStubs[last]
 *
 * Regression: the above-stub loop used `position: i`, which put aboveStubs[0] at
 * the TOP (position 0). That silently reversed multi-stub runs on the seller
 * side between building and saving ("the portal reorders the chain when adding").
 */

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@/lib/prisma", () => ({ prisma: {} }));

import { applyCreateChainV2 } from "@/lib/services/chains";
import { displayChainPosition } from "@/lib/chain/positions";

type Created = { position: number; stubPropertyAddress: string | null; transactionId: string | null };

function fakeTx(created: Created[]) {
  return {
    propertyChain: { create: async () => ({ id: "chain-1" }) },
    chainLink: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        created.push({
          position: data.position as number,
          stubPropertyAddress: (data.stubPropertyAddress as string) ?? null,
          transactionId: (data.transactionId as string) ?? null,
        });
        return { id: `link-${created.length}` };
      },
    },
    propertyTransaction: { update: async () => ({}) },
  };
}

describe("applyCreateChainV2 — stubs save in builder order", () => {
  it("places above stubs nearest-first (above[0] just above you, above[last] at the top)", async () => {
    const created: Created[] = [];
    await applyCreateChainV2(fakeTx(created) as never, {
      transactionId: "tx-1",
      agencyId: "ag-1",
      userId: "u-1",
      stubs: [
        { direction: "above", stubPropertyAddress: "aboveNear", stubAgencyName: "Acme" },
        { direction: "above", stubPropertyAddress: "aboveTop", stubAgencyName: "Acme" },
        { direction: "below", stubPropertyAddress: "belowNear", stubAgencyName: "Acme" },
        { direction: "below", stubPropertyAddress: "belowBottom", stubAgencyName: "Acme" },
      ],
    });

    const at = (pos: number) => created.find((c) => c.position === pos);
    const addr = (pos: number) => at(pos)?.stubPropertyAddress?.toLowerCase() ?? null;

    // Positions are contiguous 0..4 with the originator in the middle.
    expect(created.map((c) => c.position).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);

    expect(addr(0)).toBe("abovetop"); // top of the chain
    expect(addr(1)).toBe("abovenear"); // directly above the originator
    expect(at(2)?.transactionId).toBe("tx-1"); // the originator's own file
    expect(addr(3)).toBe("belownear"); // directly below the originator
    expect(addr(4)).toBe("belowbottom"); // bottom of the chain (first-time buyer end)
  });

  it("renders the ladder (displayChainPosition) top=#5 .. bottom=#1 in built order", async () => {
    const created: Created[] = [];
    await applyCreateChainV2(fakeTx(created) as never, {
      transactionId: "tx-1",
      agencyId: "ag-1",
      userId: "u-1",
      stubs: [
        { direction: "above", stubPropertyAddress: "aboveNear", stubAgencyName: "Acme" },
        { direction: "above", stubPropertyAddress: "aboveTop", stubAgencyName: "Acme" },
        { direction: "below", stubPropertyAddress: "belowNear", stubAgencyName: "Acme" },
        { direction: "below", stubPropertyAddress: "belowBottom", stubAgencyName: "Acme" },
      ],
    });

    const total = created.length; // 5
    const display = (label: string) => {
      const row = created.find((c) => (c.stubPropertyAddress ?? "").toLowerCase() === label.toLowerCase());
      return row ? displayChainPosition(row.position, total) : null;
    };

    expect(display("aboveTop")).toBe(5); // top of the ladder
    expect(display("aboveNear")).toBe(4);
    expect(display("belowNear")).toBe(2);
    expect(display("belowBottom")).toBe(1); // bottom of the ladder
  });

  it("leaves a single-sided chain (above only) contiguous and originator last", async () => {
    const created: Created[] = [];
    await applyCreateChainV2(fakeTx(created) as never, {
      transactionId: "tx-1",
      agencyId: "ag-1",
      userId: "u-1",
      stubs: [
        { direction: "above", stubPropertyAddress: "aboveNear", stubAgencyName: "Acme" },
        { direction: "above", stubPropertyAddress: "aboveTop", stubAgencyName: "Acme" },
      ],
    });
    const at = (pos: number) => created.find((c) => c.position === pos);
    expect(at(0)?.stubPropertyAddress?.toLowerCase()).toBe("abovetop");
    expect(at(1)?.stubPropertyAddress?.toLowerCase()).toBe("abovenear");
    expect(at(2)?.transactionId).toBe("tx-1");
  });
});
