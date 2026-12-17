import { parse, serialize, type DefaultTreeAdapterMap } from "parse5";
import { assembleDigestPayload } from "@/lib/email/client-chase-digest";
import { buildSolicitorDigestEmail } from "@/lib/solicitor-confirm/digest-email";
import { buildRaiseBuyerEmail, buildRaiseSolicitorEmail } from "@/lib/enquiries/raise-chase-email";
import { buildEnquiryChaseEmail } from "@/lib/enquiries/chase-email";
import { buildChainUpdate } from "@/lib/emails/chain-update";
import { renderWeeklyUpdate } from "@/lib/services/client-weekly-update";
import { CLIENT_CHASE_DEFAULT, WEEKLY_UPDATE_DEFAULT, type WeeklyUpdateContent, type ClientChaseContent } from "@/lib/agency-email/templates";
import { resolveEmailTheme } from "./brand-theme";
import type { ResolvedSender } from "./agency-sender";

export const examples = ["buyer","seller","solicitor","raiseBuyer","raise","reply","weeklyBuyer","weeklySeller","chain"] as const;
export type Example = typeof examples[number];

// Strip destinations before serialisation, including signed pause/unsubscribe links.
// Never rely on an iframe sandbox to protect a copy opened in a mail client.
export function inertExample(html: string) {
  const doc = parse(html);
  function clean(parent: DefaultTreeAdapterMap["parentNode"]) {
    parent.childNodes = parent.childNodes.filter(node => {
      if (node.nodeName === "#comment") return false;
      if (!("tagName" in node)) return true;
      if (!/^(html|body|head|title|style|table|tbody|thead|tfoot|tr|td|th|div|p|a|span|strong|b|em|i|br|hr|img|center|small|h[1-6]|ul|ol|li|blockquote|font|sup|sub)$/i.test(node.tagName)) return false;
      node.attrs = node.attrs.filter(({ name, value }) =>
        /^(class|id|lang|dir|width|height|align|valign|bgcolor|role|border|cellspacing|cellpadding|colspan|rowspan|alt|color|face|size)$/.test(name) ||
        (name === "style" && !/url\s*\(|expression|@import/i.test(value)) ||
        (node.tagName === "img" && name === "src" && /^https:\/\//i.test(value) && !/\/portal\/|\/unsubscribe|\/confirm|\/claim|\/pause|\/respond/i.test(value)));
      if (node.tagName === "style" && node.childNodes.some(n => "value" in n && /@import|url\s*\(/i.test(n.value))) return false;
      clean(node);
      return true;
    });
  }
  clean(doc);
  return serialize(doc);
}

export function renderWelcomeExample(key: Example, ctx: {
  brand: string; person: string; sender: ResolvedSender;
  signature?: { html: string; text: string } | null;
  client?: ClientChaseContent; weekly?: WeeklyUpdateContent;
}) {
  const {brand, person, sender, signature} = ctx;
  const address = "14 Rose Lane, Harrogate, HG1 2AB";
  const buyer = "Alex Taylor", seller = "Sam Morgan";
  const url = "https://example.invalid/";
  const theme = sender.theme ?? resolveEmailTheme(null);
  const signed = { address, senderName: person, agencyName: brand, agentSignatureHtml: signature?.html, agentSignatureText: signature?.text };
  function make() {
    switch (key) {
      case "buyer": case "seller":
        return assembleDigestPayload({
          transaction: { id: "preview", propertyAddress: address },
          contact: { id: "preview-contact", name: key === "buyer" ? buyer : seller, portalToken: "preview" },
          milestones: [{ code: key === "buyer" ? "PM1" : "VM1" }],
          agencyName: brand, identityName: brand, recipientSide: key === "buyer" ? "purchaser" : "vendor",
          agencyCopy: ctx.client ?? CLIENT_CHASE_DEFAULT, theme, studioTheme: sender.studioTheme,
          logoUrl: sender.logoUrl, tileColor: sender.tileColor, supportEmail: sender.visibleEmail ?? sender.replyTo,
        });
      case "solicitor":
        return buildSolicitorDigestEmail({ brand, address, pricePence: 32500000, sellerNames: seller,
          buyerNames: buyer, side: "vendor", firmName: "Example Legal", ownClientNames: seller,
          steps: [{ label: "Draft contract pack issued" }], confirmUrl: "https://portal.thesalesprogressor.co.uk/s/preview", stopUrl: url,
          personName: person, agentSignatureHtml: signature?.html, agentSignatureText: signature?.text });
      case "raiseBuyer": return buildRaiseBuyerEmail({ ...signed, firstName: "Alex", fileUrl: url, theme });
      case "raise": return buildRaiseSolicitorEmail({ ...signed, clientNames: [buyer], recipientFirstName: "Jo", provideUpdateUrl: url });
      case "reply": return buildEnquiryChaseEmail({ ...signed, court: "seller_solicitor", clientNames: [seller], recipientFirstName: "Jo", provideUpdateUrl: url });
      case "weeklyBuyer": case "weeklySeller":
        return renderWeeklyUpdate({ propertyAddress: address, agency: {name: brand} },
          {name: key === "weeklyBuyer" ? buyer : seller, roleType: key === "weeklyBuyer" ? "purchaser" : "vendor", portalToken: "preview"},
          ctx.weekly ?? WEEKLY_UPDATE_DEFAULT, sender, url, null);
      case "chain": return buildChainUpdate({ recipientName: "Jamie", agencyName: brand, sellerName: seller,
        onwardAddress: "8 Maple Court, York, YO1 6AB", labels: ["instructed their solicitor"], chainUrl: url, unsubscribeUrl: url });
    }
  }
  const mail = make();
  return { subject: mail.subject.replace(/[\r\n]+/g," "), html: inertExample(mail.html), from: sender.from };
}
