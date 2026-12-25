"use client";
import { useState } from "react";
import { getSession } from "next-auth/react";
import { verifyWorkEmail } from "@/app/actions/verify-work-email";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { workEmailFieldErrors } from "@/lib/auth/work-email-errors";
import { AuthFrame, Feedback, primary, coral } from "./AuthFrame";
import { LabelInput } from "@/components/ui/LabelInput";
import { Button } from "@/components/arc/button/button";
import { SignOutLink } from "@/app/signup/pending/SignOutLink";

export function WorkEmail({ preview }: { preview?: string }) {
  const [email, setEmail] = useState(preview ? "alex@example.com" : "");
  const [sent, setSent] = useState(
    preview === "Existing account" || preview === "Code" || preview === "Wrong code",
  );
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    preview === "Connection lost"
      ? "Couldn’t verify your address. Please try again."
      : preview === "Existing account"
        ? "That email already has an account. Sign out and use your original sign-in method."
        : preview === "Wrong code"
          ? workEmailFieldErrors.code
          : "",
  );
  const [done, finish] = useState(preview === "Verified");
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = preview ? null : await verifyWorkEmail(email, sent ? code : undefined);
      if (result) setError(result);
      else if (!sent) setSent(true);
      else if (preview) finish(true);
      else {
        await getSession();
        window.location.assign("/signup/complete");
      }
    } catch {
      setError("Couldn’t verify your address. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AuthFrame
      title={done ? "Email verified" : sent ? "Check your inbox" : "Your work email"}
      preview={!!preview}
    >
      {done ? (
        <p className="auth-note">Example complete</p>
      ) : (
        <form
          className="auth-stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <p className="auth-note">
            {sent
              ? "Enter the code we sent to " + email + ". It expires in 10 minutes."
              : "Apple hid your email. We’ll verify your work address to find your agency and deliver account emails. You’ll still sign in with Apple."}
          </p>
          {sent ? (
            <LabelInput
              size="auth"
              key="code"
              locked={busy}
              label="Verification code"
              inputMode="numeric"
              autoComplete="one-time-code"
              fullWidth
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                setError("");
              }}
              accent={coral}
            />
          ) : (
            <LabelInput
              size="auth"
              key="email"
              locked={busy}
              label="Work email"
              type="email"
              autoComplete="email"
              required
              fullWidth
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
              accent={coral}
            />
          )}
          {error &&
            (Object.values(workEmailFieldErrors).includes(error) ? (
              <Feedback>{error}</Feedback>
            ) : (
              <InlineAlert kind="danger">{error}</InlineAlert>
            ))}
          <Button
            type="submit"
            size="lg"
            variant="primary"
            style={primary}
            loading={busy}
            disabled={sent ? code.length !== 6 : !email.trim()}
          >
            {sent ? "Verify email" : "Send code"}
          </Button>
          {sent && (
            <button
              type="button"
              className="auth-link"
              disabled={busy}
              onClick={() => {
                setSent(false);
                setCode("");
                setError("");
              }}
            >
              Change email or request another code
            </button>
          )}
          {!preview && <SignOutLink />}
        </form>
      )}
    </AuthFrame>
  );
}
