import type { ClientsView } from "@/app/dev/components/align/hub/lower/types";

const target = "#hub-card-clients";
const common = { logoUrl: null, logoTileColor: null, filesHref: target };
const rows: ClientsView["rows"] = [
  { ...common, logoUrl: "/boardwalk/logo-wordmark.svg", logoTileColor: "#ffffff", agencyId: "boardwalk", agencyName: "Boardwalk Property Co",
    brandColor: "#427668", activeSales: 12, pipelinePence: 360_000_000, pricedSales: 12,
    fee: { kind: "estimated", pence: 240_000, calculatedSales: 12 } },
  { ...common, agencyId: "akeman", agencyName: "Akeman Residential", brandColor: "#81649B", activeSales: 5,
    pipelinePence: 135_000_000, pricedSales: 5, fee: { kind: "missing", href: target } },
  { ...common, agencyId: "via", agencyName: "VIA Properties", brandColor: null, activeSales: 3,
    pipelinePence: 90_000_000, pricedSales: 2, fee: { kind: "estimated", pence: 60_000, calculatedSales: 2 } },
];

export const CLIENT_PORTFOLIO_OWNER: ClientsView = { kind: "clients", connectedAgencyCount: 4, agenciesHref: target, rows };
export const CLIENT_PORTFOLIO_MEMBER: ClientsView = { kind: "clients", connectedAgencyCount: 4, rows: rows.map(({ fee: _fee, ...row }) => row) };
export const CLIENT_PORTFOLIO_ZERO: ClientsView = {
  ...CLIENT_PORTFOLIO_OWNER,
  rows: rows.map((row) => ({ ...row, fee: { kind: "estimated", pence: 0, calculatedSales: row.activeSales } })),
};
export const CLIENT_PORTFOLIO_MANY: ClientsView = {
  ...CLIENT_PORTFOLIO_OWNER,
  connectedAgencyCount: 13,
  rows: [...rows, ...Array.from({ length: 9 }, (_, index) => ({
    ...common, agencyId: `fixture-${index}`, agencyName: `Regional Property Partners ${index + 1}`, brandColor: null,
    activeSales: 1, pipelinePence: 17_500_000, pricedSales: 1,
  }))],
};
