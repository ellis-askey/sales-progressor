import { EntryHelp } from "@/components/feedback/EntryHelp";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { displayChainPosition } from "@/lib/chain/positions";
import { recordInviteViewed, recordShareLinkViewed } from "@/lib/chain/funnel";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { getFileProgressPercent } from "@/lib/services/chains";
import { ClaimBackground } from "@/components/claim/ClaimBackground";
import { ClaimLogo } from "@/components/claim/ClaimLogo";
import { ClaimInviteCard, type LadderRow } from "@/components/claim/ClaimInviteCard";
import { PageTitle } from "@/components/ui/PageTitle";
import "./styles/claim-flow.css";

function Shell({
  children,
  loginHref,
}: {
  children: React.ReactNode;
  loginHref?: string | null;
}) {
  return (
    <div className="claim-page">
      <ClaimBackground />
      <header className="claim-header claim-header--b">
        <ClaimLogo />
        {loginHref && (
          <span className="claim-b-login-wrap">
            <span className="claim-b-login-label">Already have an account?</span>
            <a href={loginHref} className="claim-b-login">
              Log in
            </a>
          </span>
        )}
      </header>
      {children}
    </div>
  );
}

function ClaimError({
  title,
  body,
  contact,
}: {
  title: string;
  body: string;
  contact?: { name: string; agency: string | null } | null;
}) {
  return (
    <Shell>
      <div className="claim-error-wrap">
        <div className="claim-error-inner">
          <p className="claim-error-eyebrow">The Sales Progressor</p>
          <PageTitle title={title} color="#20242E" subtitleColor="#3F3F46" />
          <p className="claim-error-p">{body}</p>
          {contact && (
            <div className="claim-warn-card" style={{ marginTop: 16 }}>
              <p className="claim-warn-p" style={{ margin: 0 }}>
                <strong>Invited by:</strong> {contact.name}
                {contact.agency ? `, ${contact.agency}` : ""}
              </p>
            </div>
          )}
          <p className="claim-error-support">
            Need help?{" "}
            <a href="mailto:support@thesalesprogressor.co.uk">
              support@thesalesprogressor.co.uk
            </a>
          </p>
        </div>
      </div>
    </Shell>
  );
}

export default async function ClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  if (!token)
    return <ClaimError title="Invalid invite link." body="This link doesn't look right. Try copying it again, or ask the inviting agent for a new one." />;

  const link = await prisma.chainLink.findFirst({
    // Reached by the emailed invite token OR a manually-shared share token — the
    // same slot either way. shareToken selected so we can tell which was used.
    where: { OR: [{ inviteToken: token }, { shareToken: token }] },
    select: {
      id: true,
      inviteStatus: true,
      inviteTokenExpiresAt: true,
      shareToken: true,
      transactionId: true,
      inviteSentAt: true,
      stubPropertyAddress: true,
      stubAgentEmail: true,
      chain: {
        select: {
          createdByUserId: true,
          createdBy: { select: { name: true, firmName: true, image: true } },
          agency: { select: { name: true } },
          links: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              position: true,
              transactionId: true,
              createdByUserId: true,
              claimedByUserId: true,
              stubPropertyAddress: true,
              stubAgencyName: true,
              stubAgentName: true,
              stubAgentEmail: true,
              stubAgentPhone: true,
              stubPhotoStoragePath: true,
              withdrawalStatus: true,
              claimedBy: { select: { firmName: true } },
              transaction: {
                select: {
                  propertyAddress: true, status: true, photoStoragePath: true,
                  // Outsourced files carry an internal Sales Progressor as the assigned
                  // manager (agencyId null). Used to attribute the invite to them.
                  assignedUser: { select: { name: true, firmName: true, image: true, agencyId: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!link)
    return (
      <ClaimError
        title="Invite not found."
        body="This invite has expired or been replaced. Ask the inviting agent for a new one."
      />
    );
  // Which token got them here. A share link has no expiry; the emailed invite does.
  const isShareToken = link.shareToken != null && link.shareToken === token;
  if (link.transactionId !== null || link.inviteStatus === "CLAIMED")
    return (
      <ClaimError
        title="Already claimed."
        body="This invite has already been used. If you think that's wrong, contact support."
      />
    );
  if (!isShareToken && link.inviteTokenExpiresAt && link.inviteTokenExpiresAt < new Date())
    return (
      <ClaimError
        title="This invite has expired."
        body="The link was valid for 7 days after it was sent. Ask the inviting agent to resend it."
      />
    );

  // Inviter identity. For an OUTSOURCED file (run by an internal Sales Progressor,
  // agencyId null) the invite comes FROM that progressor, not the agency user who
  // built the chain. Find the chain originator's own claimed file and, when it's
  // outsourced, attribute the invite to its assigned progressor.
  const originatorFile = link.chain.links.find(
    (l) => l.transaction && (l.claimedByUserId === link.chain.createdByUserId || l.createdByUserId === link.chain.createdByUserId),
  );
  const manager = originatorFile?.transaction?.assignedUser ?? null;
  const isOutsourced = !!manager && manager.agencyId === null;
  // White label (non-negotiable): we ALWAYS appear as the agency we're progressing
  // for — the brand stays the agency's. Only the PERSON changes: an outsourced file
  // shows its internal progressor (the one actually running it), a self-managed one
  // shows the agency user who built the chain.
  const originatorName = isOutsourced
    ? (manager!.name ?? link.chain.createdBy?.name ?? "An agent")
    : (link.chain.createdBy?.name ?? "An agent");
  const originatorAgency = link.chain.agency?.name ?? link.chain.createdBy?.firmName ?? null;
  const inviterImage = isOutsourced
    ? (manager!.image ?? null)
    : (link.chain.createdBy?.image ?? null);

  const chainBroken = link.chain.links.some(
    (cl) => cl.transaction?.status === "withdrawn" || cl.withdrawalStatus === "WITHDRAWN",
  );
  if (chainBroken) {
    return (
      <ClaimError
        title="This chain has changed."
        body="A sale in this chain has withdrawn. Ask the inviting agent for a fresh invite once the chain has been resolved."
        contact={{ name: originatorName, agency: originatorAgency }}
      />
    );
  }

  // Funnel: a genuine view of a live link. Share views stamp their own column
  // (source:"share"); emailed-invite views keep the invite stamp.
  if (isShareToken) await recordShareLinkViewed(link.id);
  else await recordInviteViewed(link.id);

  const session = await getServerSession(authOptions);
  const isLoggedIn = !!session?.user;

  let claimHref: string;
  let showLoginLink = false;

  if (isLoggedIn) {
    claimHref = `/claim/confirm?token=${token}`;
  } else {
    const existingUser = link.stubAgentEmail
      ? await prisma.user.findUnique({
          where: { email: link.stubAgentEmail.toLowerCase() },
          select: { id: true },
        })
      : null;
    if (existingUser) {
      claimHref = `/claim/login?token=${token}`;
    } else {
      claimHref = `/claim/signup?token=${token}`;
      showLoginLink = true;
    }
  }

  const chainLinks = link.chain.links;
  const invitedDate = link.inviteSentAt
    ? new Date(link.inviteSentAt).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  // A share link is for an agent doing a chain check, so it shows the WHOLE chain
  // (every sale + contact). The emailed invite keeps the teaser cap of 4 with an
  // "and X more" row.
  const MAX_VISIBLE = 4;
  const showAll = isShareToken || chainLinks.length <= MAX_VISIBLE;
  const visibleLinks = showAll ? chainLinks : chainLinks.slice(0, MAX_VISIBLE);
  const ghostCount = showAll ? 0 : chainLinks.length - MAX_VISIBLE;

  // The illustrated white claim card (avatar, photos and pills). This is now the
  // only claim landing — the coral hero A/B variant was retired 2026-09-09 (white
  // won). See docs/active/chain-invite-conversion/00-plan.md.
  const shaped = visibleLinks.map((cl) => {
    const isYours = cl.id === link.id;
    const isClaimed = cl.transactionId !== null;
    // Claimed links show the real property photo; unclaimed stub links show the
    // internal stub photo (uploaded from the chain drawer), else the placeholder.
    const photoPath = isClaimed
      ? (cl.transaction?.photoStoragePath ?? null)
      : (cl.stubPhotoStoragePath ?? null);
    // Share view only: the agent contact we hold on file for this sale, so the
    // recipient gets the whole chain directory (what we'd give on a chain check).
    // Never on the email view, never on the recipient's own row.
    const shareContact = isShareToken && !isYours;
    return {
      id: cl.id,
      displayNum: displayChainPosition(cl.position, chainLinks.length),
      status: (isYours ? "you" : isClaimed ? "joined" : "pending") as LadderRow["status"],
      address: isClaimed
        ? (cl.transaction?.propertyAddress ?? "")
        : isYours
        ? (link.stubPropertyAddress ?? "")
        : (cl.stubPropertyAddress ?? ""),
      agency: cl.claimedBy?.firmName ?? cl.stubAgencyName ?? null,
      photoPath,
      contactName: shareContact ? (cl.stubAgentName ?? null) : null,
      contactEmail: shareContact ? (cl.stubAgentEmail ?? null) : null,
      contactPhone: shareContact ? (cl.stubAgentPhone ?? null) : null,
    };
  });
  // Batch-sign every property photo in one round trip (claimed + stub).
  const signed = await getSignedUrlMap(shaped.map((r) => r.photoPath));

  // Share view only: our own sale's progress, shown as a small figure beside its
  // status. "Our" sale is the chain originator's file — the link they own (their
  // seed file) or, failing that, the first claimed sale (the one the invite email
  // calls the originating sale). Skipped entirely on the email path.
  let ourLinkId: string | null = null;
  let ourProgressPercent: number | null = null;
  if (isShareToken) {
    const originatorId = link.chain.createdByUserId;
    const ourLink =
      chainLinks.find(
        (l) =>
          l.transactionId !== null &&
          (l.claimedByUserId === originatorId ||
            (l.claimedByUserId === null && l.createdByUserId === originatorId)),
      ) ?? chainLinks.find((l) => l.transactionId !== null);
    if (ourLink?.transactionId) {
      ourLinkId = ourLink.id;
      ourProgressPercent = await getFileProgressPercent(ourLink.transactionId);
    }
  }

  const ladder: LadderRow[] = shaped.map((r) => ({
    id: r.id,
    displayNum: r.displayNum,
    status: r.status,
    address: r.address,
    agency: r.agency,
    photoUrl: r.photoPath ? (signed.get(r.photoPath) ?? null) : null,
    contactName: r.contactName,
    contactEmail: r.contactEmail,
    contactPhone: r.contactPhone,
    progressPercent: r.id === ourLinkId ? ourProgressPercent : null,
  }));

  const yourAddress = link.stubPropertyAddress ?? "your sale";
  return (
    <Shell loginHref={isLoggedIn ? null : `/claim/login?token=${token}`}>
      <ClaimInviteCard
        inviterName={originatorName}
        inviterAgency={originatorAgency}
        inviterAvatarUrl={inviterImage ?? "/claim/tsp-avatar.svg"}
        inviterHasPhoto={!!inviterImage}
        invitedDate={invitedDate}
        yourAddress={yourAddress}
        ladder={ladder}
        ghostCount={ghostCount}
        claimHref={claimHref}
        ctaMicrocopy={
          showLoginLink
            ? `You'll claim ${yourAddress} and create your free account.`
            : `You'll claim ${yourAddress}.`
        }
        shareMode={isShareToken}
      />
      {!isShareToken && <EntryHelp id="help.w047" />}
    </Shell>
  );
}
