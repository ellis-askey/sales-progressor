"use client"

import { useEffect, useId, useState } from "react"
import { signIn } from "next-auth/react"
import Link from "next/link"
import { GoogleIcon } from "./GoogleIcon"
import { MicrosoftIcon } from "./MicrosoftIcon"
import { loginPrecheck } from "@/app/actions/login-precheck"
import { LabelInput } from "@/components/ui/LabelInput"
import { InlineAlert } from "@/components/ui/InlineAlert"
import { Button } from "@/components/arc/button/button"
import { OtpInput } from "@/components/arc/otp-input/otp-input"
import "@/components/arc/cookie-consent/scope.css"
import "./auth-form.css"

const CORAL = "#FF6B4A"

export function WarmLoginForm() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState<"password" | "totp">("password")
  const [totp, setTotp] = useState("")
  // Backup codes are alphanumeric (xxxxx-xxxxx), so they can't go in the 6-box
  // numeric OTP — this swaps that field for a plain text one.
  const [useBackupCode, setUseBackupCode] = useState(false)
  const [ssoLoading, setSsoLoading] = useState<string | null>(null)
  const [emailError, setEmailError] = useState("")
  const emailErrorId = useId()
  // Provider sign-in that failed or was cancelled bounces back with ?error=…;
  // surface it so the user isn't dropped on a silent form. Read on mount from the
  // URL (no useSearchParams, so the page needs no Suspense boundary).
  const [oauthFailed, setOauthFailed] = useState(false)
  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("error")) {
      setOauthFailed(true)
    }
  }, [])

  const emailLooksValid = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())

  async function completeSignIn(code?: string) {
    try {
      const result = await signIn("credentials", { email: email.trim(), password, totp: code ?? "", redirect: false })
      if (result?.error || !result?.ok) {
        setLoading(false)
        setError(code !== undefined ? "That code isn't right. Try again, or use a backup code." : "Incorrect email or password.")
      } else {
        // Full navigation (not router.push) so the pre-paint ThemeModeBoot script
        // runs on the agent app's first load — a client nav skips it and the shell
        // paints a frame with the wrong theme (the "weird nav" on first sign-in).
        window.location.assign("/")
        // loading stays true — component unmounts on navigation, no flash
      }
    } catch {
      setLoading(false)
      setError("Something went wrong. Please try again.")
    }
  }

  // Submit a 2FA code, setting the busy state the way handleSubmit does — so the
  // OTP can auto-submit the moment its sixth digit lands.
  function submitTotp(code: string) {
    setError(null)
    setLoading(true)
    void completeSignIn(code)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    if (stage === "password" && !emailLooksValid(email)) {
      setEmailError("Enter a valid email address")
      return
    }

    setLoading(true)

    try {
      if (stage === "totp") {
        await completeSignIn(totp.trim())
        return
      }

      // Check the password first so we only ask for a 2FA code when the account
      // actually has it on. authorize() still enforces the code independently.
      const pre = await loginPrecheck({ email: email.trim(), password })
      if (!pre.ok) {
        setLoading(false)
        setError(pre.rateLimited
          ? `Too many sign-in attempts. Please wait ${pre.retryMinutes ?? 15} minutes and try again.`
          : "Incorrect email or password.")
        return
      }
      if (pre.needs2fa) {
        setLoading(false)
        setStage("totp")
        return
      }
      await completeSignIn()
    } catch {
      setLoading(false)
      setError("Something went wrong. Please try again.")
    }
  }

  // The arc Button shows its own busy state (spinner, stays focusable) via
  // `loading`. It disables only when the password step is missing a valid
  // email or a password, or the code step is empty.
  const fieldsEmpty = stage === "password" ? (!emailLooksValid(email) || !password) : !totp.trim()

  // Coral submit — the arc Button's style, the login's colour. Overriding the
  // primary's ink/slab tokens turns it coral without touching the component.
  const coralVars = { "--foreground": CORAL, "--background": "#ffffff" } as React.CSSProperties

  return (
    <>
      {/* --lbi-top: 0 drops each field's label-room padding so the 16px gap is
          the real space between field outlines (the lifted label's ~6px of
          overhang lives inside the gap). */}
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px", "--lbi-top": "0px" } as React.CSSProperties}>

        {stage === "password" && (
        <>
        {/* SSO buttons — top of form */}
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="auth-sso"
            loading={ssoLoading === "google"}
            disabled={loading || ssoLoading !== null}
            onClick={() => { setSsoLoading("google"); signIn("google", { callbackUrl: "/" }); }}
            aria-label="Continue with Google"
            style={{ width: "100%" }}
          >
            <GoogleIcon />
            Continue with Google
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="auth-sso"
            loading={ssoLoading === "azure-ad"}
            disabled={loading || ssoLoading !== null}
            onClick={() => { setSsoLoading("azure-ad"); signIn("azure-ad", { callbackUrl: "/" }); }}
            aria-label="Continue with Microsoft"
            style={{ width: "100%" }}
          >
            <MicrosoftIcon />
            Continue with Microsoft
          </Button>
        </div>

        <div className="auth-divider">
          <i aria-hidden="true" />
          <span>or sign in with email</span>
          <i aria-hidden="true" />
        </div>

        {/* The label lives inside the field now (no eyebrow). Email stays
            lower-cased on blur as before. */}
        <div>
          <LabelInput
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            accent={emailError ? "#C73E3E" : CORAL}
            invalid={!!emailError}
            describedBy={emailError ? emailErrorId : undefined}
            fullWidth
            required
            value={email}
            onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(""); }}
            onBlur={(e) => {
              const v = e.target.value.trim();
              if (v) setEmail(v.toLowerCase());
              setEmailError(v && !emailLooksValid(v) ? "Enter a valid email address" : "");
            }}
          />
          <div className="auth-note" data-show={emailError ? "true" : undefined}>
            <p id={emailErrorId} className="auth-note-danger" role={emailError ? "alert" : undefined}>{emailError}</p>
          </div>
        </div>

        <div>
          <LabelInput
            field="Password"
            name="password"
            autoComplete="current-password"
            accent={CORAL}
            fullWidth
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div className="auth-forgot">
            <Link href="/forgot-password" className="auth-link">
              Forgot password?
            </Link>
          </div>
        </div>
        </>
        )}

        {stage === "totp" && (
          <div>
            {!useBackupCode ? (
              <div
                className="arc-scope"
                style={{ "--accent": CORAL, "--accent-strong": CORAL, "--accent-subtle": "rgba(255,107,74,0.08)" } as React.CSSProperties}
              >
                <OtpInput
                  label="Authenticator code"
                  length={6}
                  inputMode="numeric"
                  autoFocus
                  value={totp}
                  onChange={(v: string) => {
                    setTotp(v)
                    if (error) setError(null)
                    if (v.length === 6 && !loading) submitTotp(v)
                  }}
                  description="Enter the 6-digit code from your authenticator app."
                  error={error ?? undefined}
                />
                <button
                  type="button"
                  onClick={() => { setUseBackupCode(true); setTotp(""); setError(null) }}
                  className="auth-text-btn"
                  style={{ marginTop: "10px" }}
                >
                  Use a backup code instead
                </button>
              </div>
            ) : (
              <div>
                <LabelInput
                  label="Backup code"
                  type="text"
                  name="totp"
                  accent={CORAL}
                  fullWidth
                  autoFocus
                  value={totp}
                  onChange={(e) => setTotp(e.target.value)}
                />
                <p style={{ margin: "8px 0 0", fontSize: "12px", lineHeight: 1.4, color: "rgba(45,24,16,0.55)" }}>
                  Enter one of your backup codes (for example, a3f9k-mn2pq).
                </p>
                <button
                  type="button"
                  onClick={() => { setUseBackupCode(false); setTotp(""); setError(null) }}
                  className="auth-text-btn"
                  style={{ marginTop: "10px" }}
                >
                  Use authenticator code instead
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => { setStage("password"); setTotp(""); setError(null); setUseBackupCode(false) }}
              className="auth-text-btn"
              data-quiet="true"
              style={{ marginTop: "10px", display: "block" }}
            >
              ← Back
            </button>
          </div>
        )}

        {/* Form-level error. In OTP mode the field shows its own inline error (and
            shakes), so the banner is suppressed there to avoid saying it twice. An
            interactive error wins over the OAuth-cancel message. */}
        {(() => {
          const banner = error ?? (oauthFailed ? "We couldn't sign you in with that provider. Try again." : null)
          return banner && !(stage === "totp" && !useBackupCode)
            ? <InlineAlert kind="danger" className="auth-banner">{banner}</InlineAlert>
            : null
        })()}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="auth-submit"
          loading={loading}
          disabled={fieldsEmpty}
          style={{ ...coralVars, width: "100%" }}
        >
          {stage === "totp" ? "Verify code" : "Sign in"}
        </Button>

        {stage === "password" && (
          <p className="auth-switch">
            New here?{" "}
            <Link href="/register" className="auth-link">
              Create an account
            </Link>
          </p>
        )}

      </form>
    </>
  )
}
