import { EntryHelp } from "@/components/feedback/EntryHelp";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { moveInvitesEnabled } from "@/lib/auth/move-invites";
import { MoveInviteClient } from "./MoveInviteClient";
import { PageTitle } from "@/components/ui/PageTitle";

// Self-contained confirm page for invite-to-move. Deliberately NOT wired into the
// public negotiator-invite landing (which only supports OAuth / set-a-password
// for brand-new users). The invited person already has an account, so they sign
// in normally and open this link to confirm. See docs/active/invite-to-move/SPEC.md.

// Canonical warm card shell — matches the sign-in family + MoveInviteClient.
const CORAL = "#FF6B4A";
const shell = {
  wrap: { minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: "2rem 1rem", background: "#F6F1EC" } as const,
  card: { width: "100%", maxWidth: 440, background: "#fff", borderRadius: 16, padding: "2.25rem 2rem", boxShadow: "0 18px 50px rgba(45,24,16,0.10), 0 4px 14px rgba(45,24,16,0.05)", border: "1px solid rgba(23,23,30,0.06)", textAlign: "center" } as const,
  p: { margin: "10px 0 20px", fontSize: 14, lineHeight: 1.6, color: "rgba(45,24,16,0.60)" } as const,
  // Flat coral primary (arc Button resting look). Inline + scoped hover so this
  // stays a server component — buttonClasses can't be called server-side.
  cta: { display: "block", width: "100%", boxSizing: "border-box", textAlign: "center", padding: "13px", borderRadius: 10, background: CORAL, color: "#fff", fontSize: 15, fontWeight: 600, textDecoration: "none", transition: "background 0.12s ease" } as const,
};

function Card({ title, body, cta }: { title: string; body: string; cta?: { href: string; label: string } }) {
  return (
    <div style={shell.wrap}>
      <style dangerouslySetInnerHTML={{ __html: `.mi-cta:hover{background:#E85A35}` }} />
      <div style={shell.card}>
        <PageTitle title={title} style={{ marginBottom: 10 }} />
        <p style={shell.p}>{body}</p>
        {cta && (
          <a href={cta.href} className="mi-cta" style={shell.cta}>
            {cta.label}
          </a>
        )}
      </div>
    </div>
  );
}

export default async function MoveInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!moveInvitesEnabled()) redirect("/login");

  const invitation = await prisma.negotiatorInvitation.findUnique({
    where: { token },
    select: {
      negotiatorEmail: true,
      acceptedAt: true,
      cancelledAt: true,
      expiresAt: true,
      agency: { select: { name: true } },
      invitedBy: { select: { name: true } },
    },
  });

  if (!invitation || invitation.cancelledAt) {
    return <Card title="Invitation not found." body="This invitation link is no longer valid. Ask the person who invited you to send a new one." cta={{ href: "/login", label: "Go to sign in" }} />;
  }
  if (invitation.acceptedAt) {
    return <Card title="Already used." body="This invitation has already been used. Sign in to your account to continue." cta={{ href: "/login", label: "Go to sign in" }} />;
  }
  if (invitation.expiresAt < new Date()) {
    return <Card title="Invitation expired." body="This invitation link has expired. Ask the person who invited you to send a new one." cta={{ href: "/login", label: "Go to sign in" }} />;
  }

  const session = await getServerSession(authOptions);
  const agencyName = invitation.agency.name;
  const invitedByName = invitation.invitedBy?.name ?? "Your agency";

  if (!session?.user) {
    return (
      <Card
        title={`Join ${agencyName}.`}
        body={`Sign in to your Sales Progressor account, then open this link again to confirm your move to ${agencyName}.`}
        cta={{ href: "/login", label: "Go to sign in" }}
      />
    );
  }

  const emailMatch = session.user.email?.toLowerCase() === invitation.negotiatorEmail.toLowerCase();
  if (!emailMatch) {
    return (
      <MoveInviteClient
        token={token}
        agencyName={agencyName}
        invitedByName={invitedByName}
        mismatchEmail={session.user.email ?? ""}
        inviteEmail={invitation.negotiatorEmail}
      />
    );
  }

  return <MoveInviteClient guidance={<EntryHelp id="help.w007" />} token={token} agencyName={agencyName} invitedByName={invitedByName} />;
}
