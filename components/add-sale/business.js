import { calculateClientFee } from "@/lib/progression/client-fees";
import { computeFee } from "@/lib/billing/fee";
import { same, trim, validateEmail, validatePhone, roles } from "./file-model";
export const gbp = (n) =>
  n == null
    ? "—"
    : new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: "GBP",
        minimumFractionDigits: n % 100 ? 2 : 0,
        maximumFractionDigits: 2,
      }).format(n / 100);
export const payment = (v) =>
  v == null || String(v).trim() === ""
    ? null
    : /^(?:\d{1,10})(?:\.\d{1,2})?$/.test(v)
      ? Math.round(Number(v) * 100)
      : null;
export const sellPrice = (d) => payment(d.price);
export const rateDescription = (rate, d) => {
  switch (rate?.type) {
    case "flat":
      return "Fixed fee per sale";
    case "percent":
      return rate.bps / 100 + "% of the agreed price";
    case "tiered":
      return d.price
        ? "Price band · " +
            (Number(d.price) <= 5e5
              ? "Up to £500,000"
              : Number(d.price) <= 75e4
                ? "£500,001 to £750,000"
                : "Over £750,000")
        : "Based on the agreed price";
    case "tenure":
      return d.tenure ? d.tenure + " rate" : "Based on tenure";
    default:
      return "Fee not set";
  }
};
export function responsibility(c) {
  const { d, entry, agency, out, config } = c;
  const client = entry === "client",
    internal = !out && !client && config.inHouseProgressionEnabled;
  const me = config.actor;
  const id = client ? d.clientLead : internal ? d.lead : d.owner;
  const assigned =
    [...config.team, ...config.agents].find((n) => n.id === id)?.name || (internal ? "Decide later" : me);
  const provider = out ? config.firms.find((t) => t.id === d.provider) : client ? agency : null;
  const name = out ? provider?.agency || "Choose a progressor" : assigned;
  return { client, internal, name, me, assigned, provider, display: name === me ? name + " (you)" : name };
}
export const referrals = (d, fund) =>
  [
    ["buyerLaw", "Buyer’s solicitor"],
    ["sellerLaw", "Seller’s solicitor"],
    ...(fund === "Mortgage" ? [["buyerBroker", "Buyer’s broker"]] : []),
    ...(d.onward ? [["sellerBroker", "Seller’s broker"]] : []),
  ].filter(([id]) => d[id]?.referred);
export const rateNeeds = (r, d) =>
  !r
    ? "Fee not set"
    : r.type === "tenure" && !d.tenure
      ? "Choose tenure"
      : (r.type === "tiered" || r.type === "percent") && !sellPrice(d)
        ? "Add the agreed price"
        : "";
export function statement(c) {
  const { d, fund, out, allowance } = c;
  const { client, provider } = responsibility(c);
  const price = sellPrice(d);
  const issue = client || out ? (!provider ? "Choose a progressor" : rateNeeds(provider.rate, d)) : "";
  const charge = issue
    ? null
    : provider?.id === "tsp"
      ? computeFee("outsourced", price, null, c.config.override, c.config.pricingVersion).totalPence
      : provider
        ? calculateClientFee(provider.rate, price, d.tenure?.toLowerCase())
        : allowance
          ? 0
          : computeFee("self_managed", price, null, c.config.override, c.config.pricingVersion).totalPence;
  const fixed = d.basis === "fixed",
    amount = fixed ? d.fixedFee : d.pctFee;
  const invalid =
    !!amount &&
    (fixed
      ? payment(amount) == null
      : !/^\d{1,3}(\.\d{1,3})?$/.test(amount) || Number(amount) <= 0 || Number(amount) > 100);
  const raw =
    !amount || invalid
      ? null
      : fixed
        ? payment(amount)
        : !price
          ? null
          : Math.round((price * Math.round(Number(amount) * 1e3)) / 1e5);
  const gross = raw == null ? null : d.vat === "inc" ? raw : Math.round(raw * 1.2);
  const ex = gross == null ? null : d.vat === "inc" ? Math.round(raw / 1.2) : raw;
  const refs = client ? [] : referrals(d, fund);
  const pending = refs.some(([key]) => !/^\d{1,7}(?:\.\d{1,2})?$/.test(d[key].fee || ""));
  const income = refs.reduce((s, [key]) => s + (payment(d[key].fee) || 0), 0);
  const net = gross == null || charge == null || pending ? null : gross + income - charge;
  return {
    client,
    price,
    provider,
    issue,
    charge,
    fixed,
    amount,
    invalid,
    raw,
    gross,
    ex,
    refs,
    pending,
    income,
    net,
  };
}
export const keyOf = (s) =>
  trim(s)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export const sameProperty = (a, b) =>
  same(a.street, b.street) && (a.pc && b.pc ? same(a.pc, b.pc) : !(a.town && b.town) || same(a.town, b.town));
export const branch = (d, side) => (d.links || []).filter((p) => p.side === side);
export const rootNode = (d) => ({
  street: d.street,
  town: d.town,
  pc: d.pc,
  photo: d.photo,
  uid: "home",
  kind: "home",
});
export const ordered = (d) => [...branch(d, "up").reverse(), rootNode(d), ...branch(d, "down")];
export const linkTitle = (n) => n.street || n.pc || (n.kind === "home" ? "This property" : "Address to follow");
export const invitees = (d) =>
  (d.links || []).filter((n) => n.kind !== "file" && n.invite && validateEmail(n.email));
export const direction = (side) => (side === "up" ? "above" : "below");
export const chainPrompt = (d, fund) => fund === "Cash from a sale" && !branch(d, "down").length && !d.ends?.down;
export const mailFor = c => (c.out ? responsibility(c).provider?.mail : null) || c.config.mail;
export function chainContactIssue(d,n) {
  if(n.kind === "file") return "";
  if(trim(n.phone) && !validatePhone(n.phone)) return "Check the chain agent’s phone number";
  if((trim(n.email) || n.invite) && !validateEmail(n.email)) return "Check the chain agent’s email";
  const email = v=>trim(v).toLowerCase();
  if (n.invite && (roles.some(k=>trim(d[k]) && email(d[k+"Email"])===email(n.email)) ||
    d.links?.some(a=>a.uid!==n.uid && a.invite && a.kind!=="file" && email(a.email)===email(n.email))))
    return "Use a separate email address for each invitation, or switch this invitation off";
  return "";
}
export function reviewIssues(c) {
  const { d, fund, out, entry } = c,
    result = [];
  const f = statement(c);
  if (f.issue)
    result.push([
      f.issue === "Add the agreed price" ? "price" : f.issue === "Choose tenure" ? "tenure" : "team",
      f.issue === "Fee not set"
        ? entry === "client"
          ? "Set a fee for " + c.agency.agency
          : "Check the progression fee"
        : f.issue,
    ]);
  if (entry !== "client") {
    if (f.invalid) result.push(["fees", "Check your commission"]);
    else if (f.amount && !f.fixed && !f.price && !result.some((r) => r[0] === "price"))
      result.push(["price", "Add a price to calculate commission"]);
    if (f.pending) result.push(["fees", "Check the referral amount"]);
  }
  for (const n of d.links || []) {
    const problem = chainContactIssue(d,n);
    if(problem) result.push(["chain",problem]);
  }
  if ((d.links || []).some((n) => sameProperty(n, d)))
    result.push(["chain", "This property is already in the chain"]);
  if (fund === "Cash from a sale" && d.ends?.down && !branch(d, "down").length)
    result.push(["chain", "Check the buyer’s related sale"]);
  if (d.onward && d.ends?.up && !branch(d, "up").length)
    result.push(["chain", "Check the seller’s onward purchase"]);
  return result;
}
