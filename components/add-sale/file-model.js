import { looksLikeBusiness } from "@/lib/contacts/business";
import { computeAutoNrCodes } from "@/lib/milestone-auto-nr";
import { findContactConflict, phoneToCanonicalDigits } from "@/lib/contacts/dedupe";
export const sides = ["buyer", "seller"];
export const ids = (s) => [s, s + "2", s + "3", s + "4"];
export const roles = sides.flatMap(ids);
export const firmKey = (k) => (k.startsWith("buyer") ? "b" : "s") + "Firm" + k.replace(/\D+/g, "");
export const sideName = (s) => (s === "buyer" ? "Buyer" : "Seller");
export const trim = (v) => String(v ?? "").trim();
const key = (s) =>
  trim(s)
    .toLowerCase()
    .replace(/[^\p{L}\d]/gu, "");
export const same = (a, b) => !!key(a) && key(a) === key(b);
export const isOrg = (s) => looksLikeBusiness(s) || /\bcouncil\b/i.test(s || "");
export const corporate = (d, k) => d[k + "Company"] ?? isOrg(d[k]);
export const personFields = ["", "Phone", "Email", "Company", "Rep", "Invite"];
export const validateEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trim(v));
export const validatePhone = (v) =>
  /^\+?[\s()\d.-]+$/.test(trim(v)) && /^\d{7,15}$/.test(phoneToCanonicalDigits(v) || "");
export const peopleOf = (d, side) =>
  ids(side).filter((k) => trim(d[k]) || trim(d[k + "Rep"]) || trim(d[k + "Email"]) || trim(d[k + "Phone"]));
const identity = (d, k) => ({ name: trim(d[k]) || k, email: d[k + "Email"], phone: d[k + "Phone"] });
export function errorsFor(d, k) {
  const { email, phone } = identity(d, k);
  let e = {};
  if (!trim(d[k])) e.name = corporate(d, k) ? "Add the company name." : "Add a name.";
  if (email && !validateEmail(email)) e.email = "Check the email address.";
  if (phone && !validatePhone(phone)) e.phone = "Check the phone number.";
  for (const field of ["phone", "email"]) {
    const other = findContactConflict(
      { name: d[k], [field]: field === "phone" ? phone : email },
      roles.filter((x) => x !== k).map((x) => identity(d, x)),
    );
    if (other)
      e[field] = (field === "email" ? "This email" : "This number") + " is already used by " + other.withName + ".";
  }
  return e;
}
export function proOf(d, side, broker = false) {
  const k = side + (broker ? "Broker" : "Law");
  if (d[k] !== void 0) return d[k];
  if (broker) return null;
  const prefix = firmKey(side);
  const names = ids(side)
    .map((x) => trim(d[firmKey(x)]))
    .filter(Boolean);
  const firms = names.filter((v, i) => names.findIndex((n) => same(n, v)) === i);
  const name = firms[0] || "",
    handler = d[prefix + "Handler"] || "",
    phone = d[prefix + "Phone"] || "",
    email = d[prefix + "Email"] || "";
  if (!name && !handler && !phone && !email) return null;
  return { name, handler, phone, email, matched: false, choices: firms.length > 1 ? firms : null, source: true };
}
export function checkPro(p, broker = false) {
  if (!p) return "";
  if (p.choices) return "Choose one firm for this side";
  if (p.conflict) return "Compare contact details";
  if (!trim(p.name)) return "Add the firm’s name";
  if (!trim(p.handler)) return broker ? "Choose a broker" : "Choose a case handler";
  if ((!p.matched || p.email) && !validateEmail(p.email)) return "Check the email address";
  if (
    (!p.matched || p.phone) &&
    (!validatePhone(p.phone) || (!broker && !p.matched && trim(p.phone).replace(/\D/g, "").length < 10))
  )
    return "Check the phone number";
  if (p.referred && p.fee && !/^\d{1,7}(?:\.\d{1,2})?$/.test(p.fee)) return "Check the referral fee";
  return "";
}
export function fieldTitle(k) {
  const direct = {
    street: "street address",
    town: "town or city",
    pc: "postcode",
    price: "agreed price",
    tenure: "tenure",
  };
  if (direct[k]) return direct[k];
  const [, group, num, field] = k.match(/^(buyer|seller|bFirm|sFirm)([2-4]?)(.*)$/) || [];
  if (!group) return "memo detail";
  const side = group[0] === "b" ? "buyer" : "seller";
  const suffix = { Handler: "case handler", Email: "email", Phone: "phone", Rep: "representative" }[field];
  return (
    side +
    (num ? " " + num : "") +
    "’s " +
    (group.endsWith("Firm") ? "solicitor" + (suffix ? " " + suffix : "") : suffix || "name")
  );
}
export const propKeys = ["street", "town", "pc", "price", "tenure"];
export const memoFlags = (d) => [...new Set((d.checks || []).filter((k) => trim(d[k])))];
export function checkFile(d, fund, outsource) {
  const problems = [];
  if (!trim(d.street)) problems.push(["property", "Enter the property address"]);
  if (!d.tenure) problems.push(["tenure", "Choose a tenure"]);
  if (!fund) problems.push(["fund", "Choose how the buyer is paying"]);
  for (const field of memoFlags(d)) problems.push(["verify:" + field, "Check " + fieldTitle(field)]);
  for (let side of sides) {
    const people = peopleOf(d, side);
    for (const k of people) {
      const issue = Object.values(errorsFor(d, k))[0];
      if (issue) problems.push([k, issue]);
    }
    if (
      outsource &&
      !people.some((k) => trim(d[k]) && (validateEmail(d[k + "Email"]) || validatePhone(d[k + "Phone"])))
    ) {
      problems.push([people[0] || side, "Add a " + side + " with a phone number or email"]);
    }
    for (let broker of [false, true]) {
      if (broker && (side === "seller" ? !d.onward : fund !== "Mortgage")) continue;
      const item = proOf(d, side, broker);
      const error = checkPro(item, broker);
      if (error) problems.push([side + (broker ? "Broker" : "Law"), sideName(side) + " · " + error]);
      else if (!broker && !item && outsource)
        problems.push([side + "Law", "Add the " + side + "’s solicitor and case handler"]);
    }
  }
  return problems;
}
export const milestones = (d, fund) => {
  const ignore = computeAutoNrCodes(
    ["mortgage", "cash_buyer", "cash_from_proceeds"][["Mortgage", "Cash", "Cash from a sale"].indexOf(fund)],
    d.tenure?.toLowerCase(),
    !!d.managed && d.tenure === "Freehold",
    !!d.sharedOwnership,
  );
  const grouped = [
    ["law", "Solicitors", ["Buyer’s solicitor instructed", "Seller’s solicitor instructed"]],
    [
      "loan",
      "Mortgage",
      [
        ...(!ignore.has("PM5")
          ? ["Mortgage application submitted", "Valuation arranged", "Mortgage offer received"]
          : []),
      ],
    ],
    [
      "funds",
      fund === "Cash from a sale" ? "Linked sale" : "Cash",
      fund === "Mortgage"
        ? []
        : fund === "Cash"
          ? ["Proof of funds checked"]
          : ["Link the sale funding this purchase"],
    ],
    [
      "pack",
      d.sharedOwnership
        ? "Housing association"
        : d.share
          ? "Share of freehold"
          : d.managed && d.tenure === "Freehold"
            ? "Managed freehold"
            : "Management pack",
      ignore.has("VM8")
        ? []
        : ["Management pack requested", "Management pack received", "Buyer’s solicitor receives the pack"],
    ],
    ["legal", "Conveyancing", ["Draft contract issued", "Searches received", "Enquiries answered"]],
    [
      "exchange",
      "Exchange",
      [...(!ignore.has("PM24") ? ["Deposit transferred"] : []), "Contracts exchanged", "Completion confirmed"],
    ],
  ];
  return grouped.filter((row) => row[2].length);
};
