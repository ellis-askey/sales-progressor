import { renderStudioEmail } from "@/lib/email/studio-render";
import type { StudioTheme } from "@/lib/email/email-theme-studio";
export type Message = {
  theme: StudioTheme;
  agency: string;
  host: string;
  name: string;
  address: string;
  headline: string;
  message: string;
  detail: string;
  cta: string;
  url: string;
  manage?: string;
  slot?: string;
  medium: string;
};
const escape = (v: string) =>
  v
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const link = (url: string) => (/^(https:\/\/|mailto:|#)/i.test(url) ? url : "#");
export function renderAppointmentEmail(m: Message) {
  const accent = /^#[0-9a-f]{6}$/i.test(m.theme.linkColor) ? m.theme.linkColor : "inherit";
  const block = m.slot
    ? '<div style="border-left:3px solid ' +
      accent +
      ';padding:4px 0 4px 14px;margin:20px 0"><b>' +
      escape(m.slot) +
      "</b><br>" +
      escape(m.medium) +
      " with " +
      escape(m.host) +
      "</div>"
    : "";
  const bodyHtml =
    '<div style="font-size:16px;line-height:1.52"><p style="margin:0 0 12px">Hi ' +
    escape(m.name) +
    ',</p><p style="margin:0">' +
    escape(m.message) +
    "</p>" +
    block +
    '<p style="margin:12px 0 16px">' +
    escape(m.detail) +
    "</p></div>";
  const manage = m.manage
    ? '<div style="margin-bottom:19px"><a style="color:' +
      accent +
      ';font-weight:600" href="' +
      escape(link(m.manage)) +
      '">Reschedule or cancel</a></div>'
    : "";
  return renderStudioEmail(
    m.theme,
    {
      headline: m.headline,
      lead: m.address,
      preheaderText: m.message,
      bodyHtml,
      cta: { label: m.cta, url: link(m.url) },
      trailingHtml:
        manage +
        '<div style="font-size:15px;line-height:1.5;padding-bottom:22px"><b>' +
        escape(m.host) +
        "</b><br>Sales progressor · " +
        escape(m.agency) +
        "</div>",
    },
    { identityName: m.agency },
  );
}
