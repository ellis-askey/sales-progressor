import { InvitationFrame } from "@/components/auth/AuthViewport";
import { redirect } from "next/navigation";
import { validateNegotiatorInvitationToken } from "@/lib/auth/validate-negotiator-invitation-token";
import { BrandMark } from "@/components/brand/BrandMark";
import { InvitedNegotiatorPasswordSignupForm } from "./InvitedNegotiatorPasswordSignupForm";

interface PasswordPageProps {
  params: Promise<{ token: string }>;
}

export default async function NegotiatorInvitePasswordPage({ params }: PasswordPageProps) {
  const { token } = await params;

  const result = await validateNegotiatorInvitationToken(token);

  if (!result.valid) {
    redirect(`/invite-negotiator/${token}`);
  }

  return (
    <InvitationFrame>
      <div style={{ textAlign: "center", marginBottom: "1.25rem" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "10px", marginBottom: "1.1rem" }}>
          <BrandMark size={38} />
          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", lineHeight: 1 }}>
            <span style={{ fontSize: "20px", fontWeight: 800, color: "#FF6B4A", letterSpacing: "0.02em" }}>TSP</span>
            <span style={{ fontSize: "9.5px", fontWeight: 700, color: "#8A7A72", letterSpacing: "0.14em", marginTop: "3px" }}>SALES PROGRESSOR</span>
          </span>
        </div>
        <h1 style={{ margin: 0, fontSize: "28px", fontWeight: 600, color: "#2D1810", letterSpacing: "-0.01em", lineHeight: 1.15 }}>
          Create your account
        </h1>
        <p style={{ margin: "0.45rem 0 0", fontSize: "13px", color: "rgba(45,24,16,0.55)", lineHeight: 1.5 }}>
          Joining <strong style={{ color: "#2D1810" }}>{result.invitation.agencyName}</strong> as a negotiator
        </p>
      </div>

      <InvitedNegotiatorPasswordSignupForm
        token={token}
        negotiatorEmail={result.invitation.negotiatorEmail}
        negotiatorName={result.invitation.negotiatorName}
      />
    </InvitationFrame>
  );
}
