import { requireSession, forbidViewer } from "@/lib/session";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { listMyConversations, type SupportActor } from "@/lib/services/support/service";
import { SupportChat } from "@/components/support/SupportChat";

// Customer-facing support messenger (Business OS Batch 4C, M1). Agents
// (director/negotiator) + progression-business members message TSP directly;
// buyers/sellers have no path here (the route lives under /agent/*) and
// viewers are read-blocked below. The actor is session-derived only (Law 7).
export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const session = await requireSession();

  const actor: SupportActor = {
    userId: session.user.id,
    agencyId: session.user.agencyId || null,
    businessId: session.user.progressionBusinessId || null,
    isSuperadmin: hasSuperAdminPowers(session),
  };

  const blocked =
    !!forbidViewer(session) || (!actor.agencyId && !actor.businessId && !actor.isSuperadmin);

  const conversations = blocked ? [] : await listMyConversations(actor);

  return (
    <div style={{ maxWidth: 860, margin: "0 auto", padding: "4px 2px 40px" }}>
      <header style={{ marginBottom: 18 }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 780, letterSpacing: "-0.02em", color: "var(--agent-text-primary)" }}>
          Message us
        </h1>
        <p style={{ margin: "6px 0 0", fontSize: 14.5, lineHeight: 1.5, color: "var(--agent-text-muted)", maxWidth: "56ch" }}>
          A direct line to The Sales Progressor team. We&apos;ll reply here and you&apos;ll see it as soon as you&apos;re back.
        </p>
      </header>

      {blocked ? (
        <p style={{ fontSize: 14, color: "var(--agent-text-muted)", padding: "32px 0" }}>
          Support messaging is available to agency and progression-business accounts.
        </p>
      ) : (
        <SupportChat
          initialConversations={conversations.map((c) => ({
            id: c.id,
            subject: c.subject,
            kind: c.kind,
            status: c.status,
            lastMessageAt: c.lastMessageAt.toISOString(),
            lastPreview: c.lastPreview,
            unreadCount: c.unreadCount,
          }))}
          currentUserId={session.user.id}
        />
      )}
    </div>
  );
}
