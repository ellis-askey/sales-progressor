"use client";
import { AgentInstallPrompt } from "@/components/agent/AgentInstallPrompt";
import { portalTrackOnboardingAction } from "@/app/actions/portal";

const events = {
  shown: "install_prompt_shown",
  interested: "install_interested",
  accepted: "install_completed",
  dismissed: "install_dismissed",
  offered: "notif_prompt_shown",
  enabled: "notif_enabled",
  declined: "notif_dismissed",
} as const;

export function PortalOnboardingToasts(props: {
  token: string;
  contactId?: string;
  photoUrl?: string | null;
  welcomePending?: boolean;
  vapidPublicKey: string;
  saleWord: string;
  addressShort: string;
  hasConfirmedStep: boolean;
  isReturningVisit: boolean;
  isNearExchange: boolean;
  hasFreshUpdate: boolean;
  preview?: "ios" | "android";
  simulatePush?: boolean;
}) {
  return (
    <AgentInstallPrompt
      id={props.contactId}
      token={props.token}
      file={{
        saleWord: props.saleWord,
        addressShort: props.addressShort,
        photoUrl: props.photoUrl,
      }}
      signals={{
        confirmed: props.hasConfirmedStep,
        returning: props.isReturningVisit,
        near: props.isNearExchange,
        fresh: props.hasFreshUpdate,
      }}
      preview={props.preview}
      simulatePush={props.simulatePush}
      welcomePending={props.welcomePending}
      vapidPublicKey={props.vapidPublicKey}
      onTrack={(action, variant) => {
        void portalTrackOnboardingAction(props.token, events[action], variant).catch(() => {});
      }}
    />
  );
}
