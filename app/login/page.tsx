import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { WarmLoginForm } from "@/components/login/WarmLoginForm";
import { BrandMark } from "@/components/brand/BrandMark";
import { PageTitle } from "@/components/ui/PageTitle";
import { TrustStrip } from "@/components/ui/TrustStrip";
import "@/components/login/auth-form.css";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to Sales Progressor to manage your residential property sales.",
  robots: { index: true, follow: true },
};

export default async function LoginPage() {
  const session = await getSession();
  if (session?.user) {
    if (session.user.role === "superadmin") redirect("/command/overview");
    redirect("/agent/hub");
  }

  return (
    <div style={{ position: "relative", minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem 1rem", overflow: "hidden" }}>
      {/* Entrance and the responsive photo live in auth-form.css, shared with
          create-account. Reduced motion turns both off. */}

      {/* Sunlit minimalist interior background photo. A faint white veil keeps
          the card area legible on narrow screens where the image crops inward. */}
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

      <div style={{ position: "relative", zIndex: 10, width: "100%", maxWidth: "400px" }}>

        <div className="auth-enter-item" style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          {/* Logo lockup: coral mark + TSP / SALES PROGRESSOR wordmark. */}
          <div style={{ display: "inline-flex", alignItems: "center", gap: "10px", marginBottom: "1.25rem" }}>
            <BrandMark size={38} />
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1 }}>
              <span style={{ fontSize: "20px", fontWeight: 800, color: "#FF6B4A", letterSpacing: "0.02em" }}>TSP</span>
              <span style={{ fontSize: "9.5px", fontWeight: 700, color: "#8A7A72", letterSpacing: "0.14em", marginTop: "3px" }}>SALES PROGRESSOR</span>
            </span>
          </div>
          <PageTitle title="Welcome back." subtitle="Sign in to Sales Progressor" />
        </div>

        <div className="auth-enter-item" style={{
          background: "#ffffff",
          borderRadius: "18px",
          border: "1px solid rgba(23,23,30,0.06)",
          padding: "1.75rem",
          boxShadow: "0 18px 50px rgba(30,20,15,0.10), 0 4px 14px rgba(30,20,15,0.05)",
          animationDelay: "70ms",
        }}>
          <WarmLoginForm />
        </div>

        <div className="auth-enter-item" style={{ marginTop: "1.25rem", display: "flex", justifyContent: "center", animationDelay: "120ms" }}>
          <TrustStrip
            variant="plain"
            items={[{ label: "SSL encrypted" }, { label: "GDPR compliant" }, { label: "UK data" }]}
          />
        </div>

      </div>
    </div>
  );
}
