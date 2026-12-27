"use client";

import { useState, useEffect } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { Arrival, type ArrivalState } from "@/components/auth/Arrival";
import { AuthFrame, Feedback } from "@/components/auth/AuthFrame";
import { Providers } from "@/components/auth/Providers";
import { checkSignupPassword } from "@/app/actions/check-signup-password";
import { completeOAuthSignup } from "@/app/actions/complete-oauth-signup";
import { getSession } from "next-auth/react";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { titleCaseKeepAcronyms } from "@/lib/utils";
import {
  attributionFromParams,
  hasAttribution,
  ATTRIBUTION_COOKIE,
  ATTRIBUTION_COOKIE_MAX_AGE,
} from "@/lib/analytics/attribution";
import * as analytics from "@/lib/analytics/posthog";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { LabelInput } from "@/components/ui/LabelInput";

import { InlineAlert } from "@/components/ui/InlineAlert";
import { Button } from "@/components/arc/button/button";
import { RadioGroup } from "@/components/arc/radio-group/radio-group";
import { Checkbox } from "@/components/arc/checkbox/checkbox";
import "@/components/arc/cookie-consent/scope.css";

type Step = 1 | 2;

const CORAL = "#FF6B4A";
// Coral submit — the arc Button's style, the register's colour.
const coralVars = { "--foreground": CORAL, "--background": "#ffffff" } as React.CSSProperties;
// Dense auth rhythm: drop the field's label-room padding so the 14px form gap is
// the real spacing between field outlines.

// Names: letters, numbers and spaces only, plus the hyphen and apostrophe real
// names use (Anne-Marie, O'Brien). Anything else just doesn't register as they
// type. Unicode-aware so accented names (José, Łukasz) still work.
function stripNameChars(v: string): string {
  return v.replace(/[^\p{L}\p{N} '’-]/gu, "");
}

export default function RegisterForm({
  guidance,
  progressorEnabled = false,
  apple,
  oauth,
  preview,
}: {
  guidance?: React.ReactNode;
  progressorEnabled?: boolean;
  apple?: boolean;
  oauth?: { email: string; defaultName: string; progressor?: boolean };
  preview?: string;
}) {
  // First-touch attribution handoff from the marketing site: the /register URL
  // carries utm_*/sp_* params. Persist them to a short-lived first-party cookie
  // so they survive both the password POST and the Google OAuth round-trip; the
  // server signup paths read the cookie and write it onto the new Agency.
  useEffect(() => {
    if (preview || oauth) return;
    try {
      const attribution = attributionFromParams(new URLSearchParams(window.location.search));
      if (hasAttribution(attribution)) {
        document.cookie = `${ATTRIBUTION_COOKIE}=${encodeURIComponent(JSON.stringify(attribution))}; path=/; max-age=${ATTRIBUTION_COOKIE_MAX_AGE}; SameSite=Lax`;
      }
    } catch {
      /* storage/URL unavailable — attribution simply won't be captured */
    }
  }, []);

  const example = !!preview;
  const [name, setName] = useState(oauth?.defaultName ?? (example ? "Alex Green" : ""));
  const [email, setEmail] = useState(oauth?.email ?? (example ? "alex@example.com" : ""));
  const [emailError, setEmailError] = useState("");
  const [password, setPassword] = useState(example ? "Example only 7!" : "");
  const [termsAccepted, setTermsAccepted] = useState(example && !oauth);
  const [firmName, setFirmName] = useState(example ? "Pinner & Co" : "");
  const [role, setRole] = useState<"director" | "negotiator">("director");
  const [isProgressor, setProgressor] = useState(
    progressorEnabled && (!!oauth?.progressor || preview === "Business"),
  );
  const [step, setStep] = useState<Step>(
    oauth ||
      preview === "Name unavailable" ||
      preview === "Full journey" ||
      preview === "Agency" ||
      preview === "Business" ||
      preview === "Creating account"
      ? 2
      : 1,
  );
  const [leaving, leave] = useState(false);
  const [back, reverse] = useState(false);
  const [busy, setBusy] = useState(preview === "Creating account" || preview === "Checking password");
  const [sso, setSso] = useState(false);
  const [error, setError] = useState(
    preview === "Connection lost" ? "Couldn’t connect. Check your connection and try again." : "",
  );
  const [firmError, setFirmError] = useState(
    preview === "Name unavailable" ? "This name is already in use. Choose another name." : "",
  );
  const [existing, setExisting] = useState(preview === "Existing email");
  const [pwError, setPwError] = useState(
    preview === "Password rejected"
      ? "That password has appeared in a known data breach. Please choose another."
      : "",
  );
  const [arrival, finish] = useState<ArrivalState | null>(
    preview === "Sign-in failed" ? "failed" : preview === "Join request" ? "pending"
    : preview === "Account created" || preview === "Slow connection" ? "created" : null,
  );
  useEffect(() => {
    if (preview === "Full journey") {
      const timer = setTimeout(() => finish("created"), 1450);
      return () => clearTimeout(timer);
    }
    if (preview !== "Step transition") return;
    const timer = setTimeout(() => move(2), 1000);
    return () => clearTimeout(timer);
  }, [preview]);
  const locked = busy || sso || leaving;
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const valid = !!name.trim() && validEmail && termsAccepted && (!!oauth || password.length >= 10);
  function move(to: Step) {
    reverse(to === 1);
    leave(true);
    setTimeout(
      () => {
        setStep(to);
        leave(false);
      },
      window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 155,
    );
  }
  function switchType() {
    setProgressor(!isProgressor);
    setTermsAccepted(false);
    setError("");
    setFirmName("");
    setFirmError("");
    if (!oauth && step === 2) move(1);
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (locked || !valid || (step === 2 && !firmName.trim())) return;
    setBusy(true);
    setError("");
    try {
      if (step === 1) {
        const check = example ? { ok: true as const } : await checkSignupPassword(password);
        if (!check.ok) {
          if ("rateLimited" in check) setError(check.error);
          else setPwError(check.error);
          return;
        }
        if (!example) analytics.track(ANALYTICS_EVENTS.SIGNUP_STARTED, {});
        move(2);
        return;
      }
      if (example) {
        finish("created");
        return;
      }
      const accountType = isProgressor ? "progressor" : "agency";
      if (oauth) {
        const fd = new FormData();
        for (const [key, value] of Object.entries({
          name,
          agencyName: firmName,
          role,
          accountType,
          termsAccepted: String(termsAccepted),
        }))
          fd.set(key, value);
        const result = await completeOAuthSignup(fd);
        if (!result.ok) {
          if (result.field === "firmName") setFirmError(result.error);
          else setError(result.error);
          return;
        }
        finish("created");
        const session = await getSession();
        finish(session?.user ? "signed" : "failed");
        return;
      }
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
          firmName: firmName.trim(),
          role,
          accountType,
          termsAccepted,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && /email/i.test(data.error)) {
          setExisting(true);
          move(1);
        } else if (res.status === 409) {
          setFirmError(data.error);
        } else if (/password/i.test(data.error)) {
          setPwError(data.error);
          move(1);
        } else setError(data.error || "Please try again.");
        return;
      }
      finish("created");
      const result = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });
      finish(result?.ok && !result.error ? (data.pending ? "pending" : "signed") : "failed");
    } catch {
      finish(previous => previous === "created" ? "failed" : previous);
      setError("Couldn’t connect. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }
  const nameField = (
    <LabelInput
      size="auth"
      label="Full name"
      type="text"
      name="name"
      autoComplete="name"
      accent={CORAL}
      fullWidth
      required
      autoFocus={!example && !oauth}
      value={name}
      onChange={(e) => setName(stripNameChars(e.target.value))}
      onBlur={() => setName(titleCaseKeepAcronyms(name.trim()))}
    />
  );
  const terms = (
    <div
      className="arc-scope"
      style={{ "--control-on": "#FF6B4A", "--control-glyph": "#ffffff" } as React.CSSProperties}
    >
      <Checkbox
        checked={termsAccepted}
        onCheckedChange={(v) => setTermsAccepted(v === true)}
        label={
          <span style={{ fontSize: "12px", color: "rgba(32,36,46,0.60)", fontWeight: 400, lineHeight: 1.5 }}>
            I agree to the{" "}
            {/* A progression business agrees to ITS OWN terms, not the
                            agency Terms of Service. The agency flow is unchanged. */}
            <a
              href={isProgressor ? "/progression-business-terms" : "/terms"}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (example) e.preventDefault();
              }}
            >
              {isProgressor ? "Sales Progression Business Terms" : "Terms of Service"}
            </a>{" "}
            and{" "}
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (example) e.preventDefault();
              }}
            >
              Privacy Policy
            </a>
          </span>
        }
      />
    </div>
  );
  const choice = progressorEnabled && (
    <p className="auth-alt">
      {isProgressor ? "Setting up a progression business." : "Progressing sales independently?"}{" "}
      <button className="auth-link" type="button" disabled={locked} onClick={switchType}>
        {isProgressor ? "Use an estate agency instead" : "Set up a progression business →"}
      </button>
    </p>
  );
  function remember(e: React.MouseEvent) {
    if (example) {
      e.preventDefault();
      return;
    }
    try {
      sessionStorage.setItem("tsp-auth-email", email.trim());
    } catch {}
  }
  return (
    <AuthFrame
      journey
      arrival={arrival && <Arrival embedded registration state={arrival} preview={preview} provider={!!oauth} />}
      preview={example}
      title={oauth ? "Finish your account" : "Create your account"}
      track={
          <>
            <p key={step + String(isProgressor)} className="auth-alt auth-in">
              {step === 1 ? "Your details" : isProgressor ? "Set up your business" : "Set up your agency"}
            </p>
            <div
              className="auth-track"
              data-step={leaving ? (back ? 1 : 2) : step}
              aria-label={"Step " + step + " of 2"}
            >
              {step === 2 && !oauth ? (
                <button
                  type="button"
                  aria-label="Back to your details"
                  disabled={locked}
                  onClick={() => {
                    setError("");
                    move(1);
                  }}
                >
                  <i />
                </button>
              ) : (
                <i />
              )}
              <i />
            </div>
          </>
      }
      footer={
        <>
          <div className="auth-guide-slot">{guidance}</div>
          <p className="auth-note auth-foot">
            {isProgressor
              ? "Joining a colleague’s business? Ask them to invite you."
              : "Already part of an existing agency? Ask your administrator to invite you."}
          </p>
        </>
      }
    >
        <div className="auth-stage" data-leaving={leaving} data-back={back}>
          <form key={step} className="auth-stack auth-in" data-back={back} onSubmit={submit}>
            {step === 1 && (
              <Providers
                register
                progressor={isProgressor}
                apple={apple}
                preview={example}
                disabled={busy || leaving}
                onBusy={setSso}
                onStart={() => {
                  setError("");
                  setPwError("");
                  setExisting(false);
                }}
                onFailure={() => setError("Couldn’t connect. Please try again.")}
              />
            )}
            <fieldset className="auth-stack" disabled={locked} style={{ padding: 0, border: 0, margin: 0 }}>
              {step === 1 ? (
                <>
                  {nameField}
                  <LabelInput
                    size="auth"
                    label="Work email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    accent={CORAL}
                    fullWidth
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailError("");
                      setExisting(false);
                    }}
                    onBlur={() => {
                      setEmail(email.trim().toLowerCase());
                      setEmailError(email && !validEmail ? "Enter a valid email address" : "");
                    }}
                  />
                  {emailError && <Feedback>{emailError}</Feedback>}
                  {existing && (
                    <Feedback>
                      That email already has an account.{" "}
                      <Link href="/login" onClick={remember}>
                        Sign in
                      </Link>{" "}
                      or{" "}
                      <Link href="/forgot-password" onClick={remember}>
                        reset your password
                      </Link>
                      .
                    </Feedback>
                  )}
                  <div className="auth-password">
                    <LabelInput
                      size="auth"
                      field="Password"
                      name="password"
                      autoComplete="new-password"
                      accent={CORAL}
                      fullWidth
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setPwError("");
                      }}
                    />
                    {pwError ? (
                      <Feedback>{pwError}</Feedback>
                    ) : (
                      <PasswordStrength password={password} guided />
                    )}
                  </div>
                  {terms}
                </>
              ) : (
                <>
                  {oauth && (
                    <>
                      <p className="auth-note">
                        Signed in as <strong>{email}</strong>
                      </p>
                      {nameField}
                    </>
                  )}
                  <LabelInput
                    size="auth"
                    label={isProgressor ? "Business name" : "Agency name"}
                    type="text"
                    name="firmName"
                    autoComplete="organization"
                    accent={CORAL}
                    fullWidth
                    required
                    autoFocus={!example}
                    value={firmName}
                    onChange={(e) => {
                      setFirmName(e.target.value);
                      setFirmError("");
                    }}
                    onBlur={() => setFirmName(titleCaseKeepAcronyms(firmName.trim()))}
                  />
                  {firmError && <Feedback>{firmError}</Feedback>}
                  {!isProgressor && (
                    <RadioGroup
                      label="What's your role?"
                      name="role"
                      value={role}
                      onValueChange={(v) => setRole(v as "director" | "negotiator")}
                      options={[
                        {
                          value: "director",
                          label: "Director",
                          description: "Manage your agency, view all sales and oversee your team.",
                        },
                        {
                          value: "negotiator",
                          label: "Negotiator",
                          description: "You’ll also administer this new agency. Use your invitation instead if you’re joining a team.",
                        },
                      ]}
                    />
                  )}

                  {oauth && terms}
                </>
              )}
            </fieldset>
            {error && <InlineAlert kind="danger">{error}</InlineAlert>}
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={!valid || sso || leaving || (step === 2 && !firmName.trim())}
              loading={busy || !!arrival}
              style={{ ...coralVars, width: "100%" }}
            >
              {step === 1 ? "Continue" : "Create account"}
            </Button>
            {step === 1 ? (
              <p className="auth-note">
                Already have an account?{" "}
                <Link href="/login" onClick={remember}>
                  Sign in
                </Link>
              </p>
            ) : (
              !oauth && (
                <button
                  type="button"
                  className="auth-link auth-back"
                  disabled={locked}
                  onClick={() => {
                    setError("");
                    move(1);
                  }}
                >
                  ← Back
                </button>
              )
            )}
            {(step === 1 || oauth || isProgressor) && choice}
          </form>
        </div>
    </AuthFrame>
  );
}
