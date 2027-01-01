// The signed-in action and reviewed assistant test must use the same
// London greeting, signature block, subject and plain-text fallback.
export function londonGreeting(): string {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", hour12: false }).format(new Date()),
  );
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function personalSignatureTest(greeting: string, sig: { html: string }) {
  const bodyHtml =
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1a1a1a">` +
    `<p>${greeting},</p>` +
    `<p>I hope you're well. This is a quick test so you can see exactly how your signature appears to the people you email.</p>` +
    `<p>If the sign-off below looks the way you want, you're all set.</p>` +
    sig.html +
    `</div>`;
  const text =
    `${greeting},\n\n` +
    `I hope you're well. This is a quick test so you can see exactly how your signature appears to the people you email.\n\n` +
    `If the sign-off below looks the way you want, you're all set.`;
  return { subject: "Your email signature (test)", text, html: bodyHtml };
}

export function clientSignatureTest(greeting: string, sig: { html: string; text: string }, identity: { company: string }) {
  const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const company = identity.company || "this client";

  const bodyHtml =
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#1a1a1a">` +
    `<p>${greeting},</p>` +
    `<p>This is a quick test so you can see how your sign-off for ${escHtml(company)} appears to the people you email.</p>` +
    `<p>If the sign-off below looks the way you want, you're all set.</p>` +
    sig.html +
    `</div>`;
  const text =
    `${greeting},\n\n` +
    `This is a quick test so you can see how your sign-off for ${company} appears to the people you email.\n\n` +
    `If the sign-off below looks the way you want, you're all set.${sig.text}`;
  return { subject: "Your client sign-off (test)", text, html: bodyHtml };
}
