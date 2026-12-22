export const sections = ["Overview","Sales","Reports","Fees & invoices","Agency settings"] as const;
export const settings = ["People","Branding","Communications","Access"] as const;
export type Section = typeof sections[number];
export type Tab = Exclude<Section,"Agency settings"> | typeof settings[number];

export function sectionFor(tab:Tab):Section {
  return settings.some(item=>item===tab) ? "Agency settings" : tab as Section;
}

export function agencyTab(query:Pick<URLSearchParams,"get">):Tab {
  const tab=query.get("tab")?.toLowerCase();
  const name=tab==="settings" ? query.get("section")?.toLowerCase()||"people" : tab;
  if(name==="branding" && (query.get("inbound")||query.get("outlook")||["sender","replies","sign-off"].includes(query.get("brand")?.toLowerCase()??"")))return "Communications";
  if(name==="fees"||name==="invoices")return "Fees & invoices";
  return settings.find(item=>item.toLowerCase()===name)??(name==="sales"?"Sales":name==="reports"?"Reports":"Overview");
}

export function agencyPath(base:string,tab:Tab) {
  if(tab==="Overview")return base;
  if(sectionFor(tab)==="Agency settings")return base+"?tab=settings&section="+tab.toLowerCase();
  return base+"?tab="+(tab==="Fees & invoices"?"fees":tab.toLowerCase());
}
