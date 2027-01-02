"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { Providers } from "@/components/auth/Providers";
import { Arrival } from "@/components/auth/Arrival";
import { AuthFrame, Feedback } from "@/components/auth/AuthFrame";
import { loginPrecheck } from "@/app/actions/login-precheck";
import { LabelInput } from "@/components/ui/LabelInput";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Button } from "@/components/arc/button/button";
import { OtpInput } from "@/components/arc/otp-input/otp-input";
import "@/components/arc/cookie-consent/scope.css";

const CORAL = "#FF6B4A";

export function WarmLoginForm({ apple, preview, resume }: { apple?: boolean; preview?: string; resume?: `/login?callbackUrl=${string}` }) {
  const [success, setSuccess] = useState(preview === "Success");
  useEffect(() => {
    if (preview !== "Full journey") return;
    const timer = setTimeout(() => setSuccess(true), 1450);
    return () => clearTimeout(timer);
  }, [preview]);
  const [sso, setSso] = useState(false);
  const [problem, setProblem] = useState(
    preview === "Too many attempts"
      ? "Too many sign-in attempts. Please wait 15 minutes and try again."
      : preview === "Different method"
        ? "This email already has an account. Use your original sign-in method."
        : preview === "Connection lost"
          ? "Couldn’t connect. Check your connection and try again."
          : "",
  );
  useEffect(() => {
    if (preview) return;
    try {
      const saved = sessionStorage.getItem("tsp-auth-email");
      if (saved) {
        setEmail(saved);
        sessionStorage.removeItem("tsp-auth-email");
      }
    } catch {}
  }, [preview]);
  const [email, setEmail] = useState(
    preview === "Incorrect password" || preview === "Connecting" || preview === "Full journey" ? "alex@example.com" : "",
  );
  const [password, setPassword] = useState(
    preview === "Incorrect password" || preview === "Connecting" || preview === "Full journey" ? "Example only" : "",
  );
  const [error, setError] = useState<string | null>(
    preview === "Invalid backup"
      ? "That backup code isn’t right. Try another."
      : preview === "Incorrect password"
        ? "Incorrect email or password."
        : preview === "Wrong code"
          ? "That code isn’t right. Try again."
          : null,
  );
  const [loading, setLoading] = useState(preview === "Connecting");
  const [stage, setStage] = useState<"password" | "totp">(
    preview && ["Authenticator", "Wrong code", "Backup code", "Invalid backup"].includes(preview)
      ? "totp"
      : "password",
  );
  const [totp, setTotp] = useState("");
  // Backup codes are alphanumeric (xxxxx-xxxxx), so they can't go in the 6-box
  // numeric OTP — this swaps that field for a plain text one.
  const [useBackupCode, setUseBackupCode] = useState(
    preview === "Backup code" || preview === "Invalid backup",
  );
  const [emailError, setEmailError] = useState("");
  // Provider sign-in that failed or was cancelled bounces back with ?error=…;
  // surface it so the user isn't dropped on a silent form. Read on mount from the
  // URL (no useSearchParams, so the page needs no Suspense boundary).
  const [oauthFailed, setOauthFailed] = useState(preview === "Provider error");
  useEffect(() => {
    if (
      !preview &&
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("error")
    ) {
      setOauthFailed(true);
      if (new URLSearchParams(window.location.search).get("error") === "OAuthAccountNotLinked")
        setProblem("This email already has an account. Use your original sign-in method.");
    }
  }, []);

  const emailLooksValid = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

  async function completeSignIn(code?: string) {
    try {
      if (preview) {
        setLoading(false);
        setSuccess(true);
        return;
      }
      const result = await signIn("credentials", {
        email: email.trim(),
        password,
        totp: code ?? "",
        redirect: false,
      });
      if (result?.error || !result?.ok) {
        setLoading(false);
        setError(
          useBackupCode
            ? "That backup code isn’t right. Try another."
            : code !== undefined
              ? "That code isn't right. Try again, or use a backup code."
              : "Incorrect email or password.",
        );
      } else {
        // Full navigation (not router.push) so the pre-paint ThemeModeBoot script
        // runs on the agent app's first load — a client nav skips it and the shell
        // paints a frame with the wrong theme (the "weird nav" on first sign-in).
        setSuccess(true);
        setLoading(false);
      }
    } catch {
      recover();
    }
  }
  function recover() {
    setLoading(false);
    setProblem("Couldn’t connect. Check your connection and try again.");
  }

  // Submit a 2FA code, setting the busy state the way handleSubmit does — so the
  // OTP can auto-submit the moment its sixth digit lands.
  function submitTotp(code: string) {
    if (loading || success) return;
    setProblem("");
    setError(null);
    setLoading(true);
    void completeSignIn(code);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || sso || success || fieldsEmpty) return;
    setProblem("");
    setOauthFailed(false);
    try {
      setError(null);
      setLoading(true);

      if (stage === "totp") {
        await completeSignIn(totp.trim());
        return;
      }

      // Check the password first so we only ask for a 2FA code when the account
      // actually has it on. authorize() still enforces the code independently.
      if (preview) {
        setLoading(false);
        setStage("totp");
        return;
      }
      const pre = await loginPrecheck({ email: email.trim(), password });
      if (!pre.ok) {
        setLoading(false);
        if (pre.rateLimited)
          setProblem(
            `Too many sign-in attempts. Please wait ${pre.retryMinutes ?? 15} minutes and try again.`,
          );
        else setError("Incorrect email or password.");
        return;
      }
      if (pre.needs2fa) {
        setLoading(false);
        setStage("totp");
        return;
      }
      await completeSignIn();
    } catch {
      recover();
    }
  }

  // Fields-empty is kept separate from loading: the arc Button shows its own
  // busy state (spinner, stays focusable) via `loading` and only disables for
  // genuinely empty fields.
  const fieldsEmpty = stage === "password" ? !email.trim() || !password : !totp.trim();

  // Coral submit — the arc Button's style, the login's colour. Overriding the
  // primary's ink/slab tokens turns it coral without touching the component.
  const coralVars = { "--foreground": CORAL, "--background": "#ffffff" } as React.CSSProperties;

  return (
    <AuthFrame
      journey
      arrival={success && <Arrival embedded state="signed" preview={preview} destination={resume} />}
      title={
        stage === "totp" ? (useBackupCode ? "Use a backup code" : "Verify your sign-in") : "Welcome back."
      }
      preview={!!preview}
      trust
    >
      <form
        onSubmit={handleSubmit}
        className="auth-stack auth-in"
        key={stage + (useBackupCode ? "backup" : "")}
      >
        {stage === "password" && (
          <>
            <Providers
              resume={resume}
              apple={apple}
              preview={!!preview}
              disabled={loading || success}
              onBusy={setSso}
              onStart={() => {
                setOauthFailed(false);
                setProblem("");
                setError(null);
                setEmailError("");
              }}
              onFailure={recover}
            />
            {/* The label lives inside the field now (no eyebrow). Email stays
            lower-cased on blur as before. */}
            <div>
              <LabelInput
                size="auth"
                label="Email address"
                type="email"
                name="email"
                autoComplete="email"
                accent={emailError ? "#C73E3E" : CORAL}
                fullWidth
                required
                value={email}
                onChange={(e) => {
                  setError(null);
                  setEmail(e.target.value);
                  if (emailError) setEmailError("");
                }}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v) setEmail(v.toLowerCase());
                  setEmailError(v && !emailLooksValid(v) ? "Enter a valid email address" : "");
                }}
              />
              {emailError && <Feedback>{emailError}</Feedback>}
            </div>

            <LabelInput
              size="auth"
              field="Password"
              name="password"
              autoComplete="current-password"
              accent={CORAL}
              fullWidth
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
            />
          </>
        )}

        {stage === "totp" && (
          <div>
            {!useBackupCode ? (
              <div
                className="arc-scope auth-otp"
                style={
                  {
                    "--accent": CORAL,
                    "--accent-strong": CORAL,
                    "--accent-subtle": "rgba(255,107,74,0.08)",
                  } as React.CSSProperties
                }
              >
                <OtpInput
                  label="Authenticator code"
                  length={6}
                  inputMode="numeric"
                  autoFocus={!preview}
                  disabled={loading || success}
                  value={totp}
                  onChange={(v: string) => {
                    setTotp(v);
                    if (error) setError(null);
                    if (v.length === 6 && !loading) submitTotp(v);
                  }}
                  description={error ? undefined : "Enter the 6-digit code from your authenticator app."}
                  error={error ?? undefined}
                />
                <button
                  disabled={loading}
                  type="button"
                  onClick={() => {
                    setUseBackupCode(true);
                    setProblem("");
                    setTotp("");
                    setError(null);
                  }}
                  className="auth-link wlink"
                >
                  Use a backup code instead
                </button>
              </div>
            ) : (
              <div>
                <LabelInput
                  size="auth"
                  label="Backup code"
                  type="text"
                  name="totp"
                  accent={CORAL}
                  fullWidth
                  autoFocus={!preview}
                  value={totp}
                  onChange={(e) => {
                    setTotp(e.target.value);
                    setError(null);
                  }}
                />
                {error ? (
                  <Feedback>{error}</Feedback>
                ) : (
                  <p style={{ margin: "8px 0 0", fontSize: "11px", color: "rgba(61,31,14,0.55)" }}>
                    Enter one of your backup codes (for example, a3f9k-mn2pq).
                  </p>
                )}
                <button
                  disabled={loading}
                  type="button"
                  onClick={() => {
                    setUseBackupCode(false);
                    setProblem("");
                    setTotp("");
                    setError(null);
                  }}
                  className="auth-link wlink"
                >
                  Use authenticator code instead
                </button>
              </div>
            )}
            <button
              disabled={loading}
              type="button"
              onClick={() => {
                setStage("password");
                setTotp("");
                setError(null);
                setUseBackupCode(false);
                setProblem("");
              }}
              className="auth-link wlink"
            >
              ← Back
            </button>
          </div>
        )}

        {error && stage === "password" && <Feedback>{error}</Feedback>}
        {(problem || oauthFailed) && (
          <InlineAlert kind="danger">
            {problem || "We couldn’t sign you in with that provider. Try again."}
          </InlineAlert>
        )}

        {stage === "password" && (
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Link
              href="/forgot-password"
              onClick={(e) => {
                if (preview) {
                  e.preventDefault();
                  return;
                }
                try {
                  sessionStorage.setItem("tsp-auth-email", email.trim());
                } catch {}
              }}
              className="wlink"
            >
              Forgot password?
            </Link>
          </div>
        )}

        <Button
          type="submit"
          data-sign-in={stage === "password" || undefined}
          variant="primary"
          size="lg"
          loading={loading || success}
          disabled={fieldsEmpty || success || sso}
          style={{ ...coralVars, width: "100%" }}
        >
          {stage === "totp" ? "Verify code" : "Sign in"}
        </Button>

        {stage === "password" && (
          <p style={{ textAlign: "center", fontSize: "13px", color: "rgba(45,24,16,0.55)", margin: 0 }}>
            New here?{" "}
            <Link
              href="/register"
              onClick={(e) => {
                if (preview) e.preventDefault();
              }}
              className="wcreate"
            >
              Create an account
            </Link>
          </p>
        )}
      </form>
    </AuthFrame>
  );
}
