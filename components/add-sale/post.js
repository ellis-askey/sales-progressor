import { buildGreeting } from "@/lib/portal-copy";
import { agencyLogoHeaderHtml } from "@/lib/email/logo-header";
import { buildPortalInviteEmail } from "@/lib/email/portal-invite";
import { buildOutsourceIntroEmail } from "@/lib/emails/outsource-intro-template";
import { buildChainOverview } from "@/lib/emails/chain-overview";
import { resolveEmailTheme } from "@/lib/email/brand-theme";
import { renderStudioEmail } from "@/lib/email/studio-render";
import { LOOKS_BY_KEY, resolveStudioTheme } from "@/lib/email/email-theme-studio";
import { corporate, roles, trim, proOf, sideName, validateEmail } from "./file-model";
import { responsibility } from "./business";
export const jobs = [
  "Client chases",
  "Solicitor chases",
  "Enquiry chases",
  "Weekly client updates",
  "Chain updates",
];
export const short = (v) => trim(v).split(/\s+/)[0] || "";
export const author = (c) => !c.out && c.config.canDesign;
export const senderOf = (c) => c.agency.agency;
export const addressKey = (p) => (p.id || p.k) + "|" + trim(p.email).toLowerCase() + "|" + p.who;
export const held = (c) => c.out && !!responsibility(c).provider?.held;
export const autoOn = (c) => (c.out ? c.mail.agentAdd !== false : c.mail.ownAdd !== false);
export const portalDefault = {
  subject: "Your {saleWord} portal: {address}",
  headline: "Your {saleWord} portal is ready",
  body: "You can now track the progress of your {saleWord} online. Check in any time to see what's been completed, what's coming next, and get updates from your team.",
  note: "This link is personal to you, so please don't share it with others. You can bookmark it and return any time.",
  cta: "Open my portal",
};
export function letters(c) {
  const { d, entry, out, mail } = c,
    r = responsibility(c),
    pro = entry === "client" || out,
    paused = held(c);
  const sender = senderOf(c),
    name = r.client ? r.assigned : r.me;
  const blocked = paused || (pro && mail.blockAgents);
  const used = new Set();
  const people = roles
    .filter((k) => trim(d[k]))
    .map((k) => {
      const email = trim(d[k + "Email"]),
        id = email.toLowerCase();
      const reason = paused
        ? "Handover pending"
        : !validateEmail(email)
          ? "No email address"
          : d[k + "OptOut"]
            ? "Opted out"
            : d[k + "Sent"]
              ? "Already invited"
              : pro && !autoOn(c)
                ? "Introductions off"
                : used.has(id)
                  ? "Address already included"
                  : "";
      if (!reason) used.add(id);
      return {
        k,
        who: d[k],
        email,
        kind: pro ? "intro" : "portal",
        type: pro ? "Introduction" : "Portal invitation",
        side: sideName(k.replace(/\d/g, "")),
        reason,
        selected: !reason && (pro || !!d[k + "Invite"]),
        fixed: pro,
        link: pro ? mail.portal !== false : true,
      };
    });
  const chains = (d.links || [])
    .filter((n) => n.kind !== "file")
    .map((n) => {
      const email = trim(n.email),
        id = email.toLowerCase();
      const reason = paused
        ? "Handover pending"
        : !validateEmail(email)
          ? "No email address"
          : blocked
            ? "Invitations off"
            : c.failedLinks?.includes(n.uid)
              ? "Link unfinished"
              : used.has(id)
                ? "Address already included"
                : "";
      if (!reason && n.invite) used.add(id);
      return {
        id: n.uid,
        who: n.agent || n.firm || n.street || "Chain agent",
        email,
        kind: "chain",
        type: "Chain invitation",
        side: n.street || n.firm,
        reason,
        selected: !reason && !!n.invite,
      };
    });
  const top = [...people, ...chains],
    now = top.filter((p) => p.selected),
    later = top.filter((p) => !p.selected);
  const clients = people.filter((p) => validateEmail(p.email) && !d[p.k + "OptOut"]);
  const lawyers = ["buyer", "seller"]
    .map((s) => proOf(d, s))
    .filter((p) => p?.handler && validateEmail(p.email))
    .map((p) => ({ who: p.handler, email: p.email }));
  const scheduled = jobs.map((type, i) => {
    const raw = i === 4 ? chains.filter((n) => n.selected) : i === 1 || i === 2 ? lawyers : clients;
    const people2 = raw.filter(
      (p, j) => raw.findIndex((t) => t.email.toLowerCase() === p.email.toLowerCase()) === j,
    );
    return {
      type,
      people: people2,
      kind: ["chase", "solicitor", "enquiry", "weekly", "updates"][i],
      enabled: !paused && !!(mail.mask & (1 << i)),
      when: [
        "When a client step is due",
        "When a legal step is due",
        "When enquiries need following up",
        "On your weekly schedule",
        "When the chain changes",
      ][i],
    };
  });
  return { sender, name, top, scheduled, now, later, pro, paused };
}
const escape = (s) =>
  String(s || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const styleFor = (design) => ({
  ...design?.theme,
  ...LOOKS_BY_KEY[design?.look]?.theme,
  ...(design?.accent ? { accentColor: design.accent } : {}),
  ...(design?.shape ? { buttonShape: design.shape } : {}),
  ...(design?.font ? { typeSystem: design.font } : {}),
});
export const editable = (k) => ["portal", "chase", "weekly"].includes(k);
export const templateFor = (kind, design) => ({
  ...(kind === "portal" ? portalDefault : { subject: "", intro: "", closing: "" }),
  ...design?.[kind],
});
export function mailRender(c, item, design = c.mail.design, local = c.mail.copies?.[addressKey(item)]) {
  const { d } = c,
    { name, sender } = letters(c),
    { kind, k } = item;
  const contact = k && corporate(d, k) ? d[k + "Rep"] || "" : item.who;
  const saleWord = k?.startsWith("buyer") ? "purchase" : "sale";
  const address = [d.street, d.town, d.pc].filter(Boolean).join(", "),
    greeting = buildGreeting(contact && !contact.includes("@") ? contact : null);
  const from = name + " @ " + sender;
  const material = styleFor(design),
    frame = resolveStudioTheme(material);
  if (kind === "intro") {
    const built = buildOutsourceIntroEmail({
      clientFirstName: short(contact) || null,
      address,
      agentFirstName: short(name),
      agentLastName: name.split(" ").slice(1).join(" "),
      agencyName: sender,
      portalUrl: item.link ? "#portal" : null,
      saleNoun: saleWord,
      whatsappUrl: c.mail.whatsappUrl ?? null,
    });
    return { ...built, from };
  }
  if (kind === "chain") {
    const built = buildChainOverview({
      saleAddress: item.side || "Your property",
      originatingAddress: address,
      chainSize: 1 + d.links.length,
      connectedCount: 1 + d.links.filter((n) => n.kind === "file").length,
      chainUrl: "#chain",
      declineUrl: "#decline",
    });
    return { ...built, from: "TSP · " + sender };
  }
  const data = kind === "portal" && local ? local : templateFor(kind, design);
  if (kind === "portal") {
    const content = Object.fromEntries(Object.entries(data).map(([key, val]) => [key, escape(val)]));
    const built = buildPortalInviteEmail({
      agencyName: escape(sender),
      address: escape(address),
      saleWord,
      greeting: escape(greeting),
      portalUrl: "#portal",
      theme: resolveEmailTheme(material),
      studioTheme: resolveStudioTheme(material),
      logoBand: agencyLogoHeaderHtml({logoUrl:design?.logoUrl,tileColor:design?.tileColor,scale:design?.logoScale,align:design?.logoAlign}),
      identityName: sender,
      logoUrl: design?.logoUrl,
      tileColor: design?.tileColor,
      content,
    });
    return {
      ...built,
      subject: data.subject.replaceAll("{address}", address).replaceAll("{saleWord}", saleWord),
      from,
    };
  }
  const head = {
    chase: "A quick check on your " + saleWord,
    weekly: "Your weekly update",
    solicitor: "Progress on " + address,
    enquiry: "Outstanding enquiries",
    updates: "An update on the chain",
  }[kind];
  const step = proOf(d, saleWord === "sale" ? "seller" : "buyer");
  const note = {
    chase: step
      ? "Have you asked " +
        step.name +
        " to act for you? Please confirm in your portal so we can record the instruction."
      : "Have you chosen a solicitor yet? Please add their details to your portal when you have them.",
    weekly:
      "You can check the latest progress on " +
      address +
      " in your portal, including the next steps for your " +
      saleWord +
      ".",
    solicitor:
      "Please could you confirm whether you have received instructions to act and let us know if anything is outstanding?",
    enquiry: "Could you let us know which enquiries are still outstanding and when replies are expected?",
    updates:
      "There’s been a change in the chain for " + address + ". Open your chain view to check the latest position.",
  }[kind];
  const html = renderStudioEmail(
    frame,
    {
      eyebrow: escape(address),
      headline: escape(head),
      greeting: escape(greeting),
      blocks: [data.intro, note, data.closing].filter(Boolean).map((s) => ({ html: escape(s) })),
      cta: kind === "weekly" || kind === "chase" ? { label: "Open my portal", url: "#portal" } : null,
    },
    { identityName: sender },
  );
  return { subject: data.subject || head + " · " + address, html, from };
}
