// Return a signed-in PAGE only. No document URL, authorisation token,
// payment session or acceptance request is ever returned to chat.
const pages = {
  agency: "/agent/account/billing",
  plan: "/agent/settings/billing",
  settings: "/agent/settings/business?area=invoices",
  vat: "/agent/settings/business?area=vat",
  ledger: "/agent/settings/invoices",
  client: "/agent/clients/",
} as const;

export function billingPage(baseUrl: string, destination: keyof typeof pages, clientRef?: string, tab?: "sales" | "fees") {
  const origin = new URL(baseUrl);
  if (origin.username || origin.password || (origin.protocol !== "https:" &&
      !(origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname)))) return {};
  let path: string = pages[destination];
  if (destination === "client") {
    if (!clientRef || !/^[A-Za-z0-9_-]{1,128}$/.test(clientRef)) return {};
    path += clientRef + (tab === "fees" ? "?tab=fees" : "?tab=sales");
  }
  return { openInTsp: new URL(path, origin).href };
}
