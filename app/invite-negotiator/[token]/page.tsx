import { EntryHelp } from "@/components/feedback/EntryHelp";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { validateNegotiatorInvitationToken } from "@/lib/auth/validate-negotiator-invitation-token";
import { BrandMark } from "@/components/brand/BrandMark";
import { NegotiatorInvitationLandingClient } from "./NegotiatorInvitationLandingClient";

interface InvitePageProps {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ mismatch?: string }>;
}

// Canonical auth shell — matches /login and /register: sunlit interior photo
// background + white veil, TSP lockup, solid white card.
function ErrorCard({ title, body }: { title: string; body: string }) {
  return (
    <div style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem 1rem", overflow: "hidden" }}>
      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes auth-enter { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: none; } }
        .auth-enter { animation: auth-enter 560ms cubic-bezier(0.22, 1, 0.36, 1) both; }
        @keyframes auth-bg-fade { from { opacity: 0; } to { opacity: 1; } }
        .auth-bg-enter { animation: auth-bg-fade 820ms ease both; }
        .auth-bg-img { background-image: url(/auth-bg-desktop.png); }
        @media (max-width: 1024px) { .auth-bg-img { background-image: url(/auth-bg-tablet.png); } }
        @media (max-width: 640px) { .auth-bg-img { background-image: url(/auth-bg-mobile.png); } }
        @media (prefers-reduced-motion: reduce) { .auth-enter, .auth-bg-enter { animation: none; } }
      ` }} />

      <div aria-hidden className="auth-bg-enter auth-bg-img" style={{
        position: "fixed", top: 0, left: 0, right: 0, height: "100vh", zIndex: 0,
        backgroundColor: "#ffffff",
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
      }} />
      <div aria-hidden style={{
        position: "fixed", top: 0, left: 0, right: 0, height: "100vh", zIndex: 1,
        background: "radial-gradient(60% 55% at 50% 48%, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.20) 55%, rgba(255,255,255,0) 100%)",
      }} />

      <div className="auth-enter" style={{ position: "relative", zIndex: 10, width: "100%", maxWidth: "400px" }}>
        <div style={{ textAlign: "center", marginBottom: "1.25rem" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: "10px" }}>
            <BrandMark size={38} />
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1 }}>
              <span style={{ fontSize: "20px", fontWeight: 800, color: "#FF6B4A", letterSpacing: "0.02em" }}>TSP</span>
              <span style={{ fontSize: "9.5px", fontWeight: 700, color: "#8A7A72", letterSpacing: "0.14em", marginTop: "3px" }}>SALES PROGRESSOR</span>
            </span>
          </div>
        </div>
        <div style={{
          background: "#ffffff",
          borderRadius: "18px",
          border: "1px solid rgba(23,23,30,0.06)",
          boxShadow: "0 18px 50px rgba(30,20,15,0.10), 0 4px 14px rgba(30,20,15,0.05)",
          padding: "2rem 1.75rem",
          textAlign: "center",
        }}>
          <h1 style={{ margin: "0 0 10px", fontSize: "20px", fontWeight: 600, color: "#2D1810", letterSpacing: "-0.01em" }}>
            {title}
          </h1>
          <p style={{ margin: "0 0 20px", fontSize: "13px", color: "rgba(45,24,16,0.55)", lineHeight: 1.6 }}>
            {body}
          </p>
          <a
            href="/login"
            style={{
              display: "inline-block",
              padding: "12px 24px",
              borderRadius: "10px",
              background: "#FF6B4A",
              color: "white",
              fontSize: "14px",
              fontWeight: 600,
              textDecoration: "none",
              boxShadow: "0 4px 20px rgba(255,107,74,0.30)",
            }}
          >
            Go to sign-in
          </a>
        </div>
      </div>
    </div>
  );
}

export default async function NegotiatorInvitePage({ params, searchParams }: InvitePageProps) {
  const { token } = await params;
  const { mismatch } = await searchParams;

  const result = await validateNegotiatorInvitationToken(token);

  if (!result.valid) {
    if (result.error === "already_accepted") {
      return <ErrorCard title="Already accepted" body="This invitation has already been used. Sign in if you've set up your account." />;
    }
    if (result.error === "expired") {
      return <ErrorCard title="Invitation expired" body="This invitation link has expired. Ask the director who invited you to send a new one." />;
    }
    // not_found or cancelled
    return <ErrorCard title="Invitation not found" body="This invitation link is no longer valid. Ask the director who invited you to send a new one." />;
  }

  const session = await getServerSession(authOptions);
  const existingEmail = session?.user?.email ?? null;

  return (
    <NegotiatorInvitationLandingClient
      token={token}
      invitation={result.invitation}
      guidance={<EntryHelp id="help.w006" />} existingEmail={existingEmail}
      mismatch={mismatch === "1"}
    />
  );
}
