import type {Item, Queue} from "./HubOperationalSection";
type Viewer = "TSP team" | "Self-managed agency" | "External progressor" | "Limited access fixture" | "No categories fixture";
const ADDRESSES = [
  ["14 Maple Court", "Pinner, HA5 3QP"], ["8 Harbour View", "Maldon, CM9 5HA"],
  ["Rose Cottage", "Dedham, CO7 6AD"], ["The Old Granary", "Coggeshall, CO6 1AA"],
];
export const CHECK_FILES = ADDRESSES.map(([label],i)=>({ id:String(i),label }));
const EMAILS = ["Signed fixtures and fittings form", "Updated draft contract pack", "Search results", "Revised memorandum of sale"];

export function fixtureRows(queue: Queue, length: number, viewer: Viewer = "TSP team"): Item[] {
  return Array.from({ length }, (_, index) => {
    const [address, location] = ADDRESSES[index % ADDRESSES.length];
    const title = index < ADDRESSES.length ? address : `${index + 1} Station Road`;
    const photo = ["a", "b", "", "c"][index];
    const identity = { fileDetails:"Active sale\nProgressor · Ellis", photoUrl: photo ? "/dev/workspace-lab/house-"+photo+".jpg" : null, id: queue + "-" + index, title, secondary: location };
    switch (queue) {
      case "searches": return {...identity,reason:"Search results outstanding",timing:"Ordered 15 Nov",duration:(29+index)+" days waiting",timingTone:"warning"};
      case "risk": return { ...identity, reason: "", duration: `${16 + index} days without progress`, timing: "Ready to exchange since 24 Nov" };
      case "mortgage": return {
        ...identity, reason: index % 2 ? "Seller’s onward mortgage offer" : "Buyer’s mortgage offer",
        timing: index % 3 === 2 || index % 2 ? "Estimated expiry 22 Dec" : "Expires 18 Dec",
        exchange: index % 3 === 1 ? "Exchange date unknown" : "Expected exchange 23 Dec",
        duration: index % 3 === 2 || index % 2 ? "11 days to estimate" : "7 days left", timingTone: index % 2 ? "muted" : "warning",
        conflict: index % 3 === 2 ? "potential" : index % 2 ? undefined : "confirmed",
      };
      case "filing": return {
        ...identity, title: EMAILS[index % EMAILS.length], secondary: "From Alex Morgan, solicitor",
        reason: index % 3 === 2 ? "No suggested file" : `Suggested file: ${title}`, timing: "Received today at 09:14",
        filing: { ids: [`email-${index}`], preview: "Please find the documents attached for the sale.",
          candidates: index % 3 === 2 ? [] : index % 3 === 1 ? [CHECK_FILES[1], CHECK_FILES[2]] : [{ id: String(index), label: title }] },
      };
      case "reviews": return {
        ...identity, reason: index % 2 ? "Check for the updated contract pack." : "Waiting for the seller’s onward purchase.",
        timing: index % 2 ? "Review due today" : "Hold review due 10 Dec", signal: index % 2 ? "Manual review" : "On hold", hold: index % 2 === 0,
      };
      case "quiet": {
        const contactGap = index % 3 === 1 && viewer !== "Self-managed agency";
        const neverOpened = index % 3 === 2 && viewer === "TSP team";
        return {
          ...identity,
          reason: neverOpened ? "No client has opened the portal." : contactGap ? "No recent contact has been recorded." : "Paulette was keeping up with the portal, then went quiet.",
          duration: neverOpened ? "35 days ago" : contactGap ? "21 days ago" : "17 days ago",
          timing: neverOpened ? "Portal set up 6 Nov" : contactGap ? "Last contact 20 Nov" : "Last opened 24 Nov",
        };
      }
    }
  });
}
