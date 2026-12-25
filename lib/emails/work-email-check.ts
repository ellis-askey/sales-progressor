export function buildWorkEmailCheck(code: string) {
  if (!/^\d{6}$/.test(code)) throw new Error("Expected six digits");
  const subject = "Verify your Sales Progressor work email";
  const note =
    "Use this code only for the Apple sign-up you started. It expires in 10 minutes. If this wasn’t you, ignore this email.";
  return {
    subject,
    text: [subject, code, note].join("\n\n"),
    html:
      '<main style="max-width:460px;margin:32px auto;padding:24px;font:16px/1.5 Arial,sans-serif;color:#20242e"><strong>Sales Progressor</strong><h2>Verify your work email</h2><p style="font-size:30px;letter-spacing:6px;background:#fff3ee;text-align:center;border-radius:14px;padding:20px">' +
      code +
      "</p><p>" +
      note +
      "</p></main>",
  };
}
