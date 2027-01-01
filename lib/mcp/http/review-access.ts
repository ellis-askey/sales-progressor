import "server-only";
import { isDeepStrictEqual } from "node:util";
import { membershipKey, OPTIONAL_SCOPES, validPermissions } from "@/lib/mcp/oauth/permissions";
import { reviewGrant } from "@/lib/services/mcp-controls";
import { readPersistentApprovalStatus } from "@/lib/mcp/actions/persistence";
import { resolveMcpIdentity } from "@/lib/mcp/oauth/identity";
import { getMcpDb } from "./in-app";
import type { ApprovalRecord } from "./confirm-page";

// A link and a valid browser session do not confer access to the file.
// Recheck at both display and decision. Execution checks the binding again.
export async function canReviewApproval(a: ApprovalRecord, uid: string): Promise<boolean> {
  if (a.actor_user_id !== uid || !a.grant_id) return false;
  try {
    const grant = await reviewGrant(uid, a.grant_id);
    if (!grant || grant.sessionVersion === null || !validPermissions(grant.scopes)) return false;
    const mcp = getMcpDb();
    const { scope, identity, actor } = await resolveMcpIdentity(mcp, uid, grant.sessionVersion);
    if (grant.scopes.some(s => OPTIONAL_SCOPES.includes(s)) &&
        (!grant.accountBinding || grant.accountBinding !== membershipKey(identity))) return false;
    const live = await readPersistentApprovalStatus(mcp, uid, a.id, { scope, grantId: a.grant_id, permissions: grant.scopes });
    if (live.status !== "pending") return false;
    if (live.action === "assign_solicitor" || live.action === "assign_broker") {
      const choice = a.display?.directoryReview;
      if (!choice) return choice === null && live.action === "assign_solicitor";
      if (live.action !== "assign_" + choice.kind) return false;
      const { directoryChoice } = await import("@/lib/services/professional-selection");
      return isDeepStrictEqual(choice, await directoryChoice(choice.kind, choice.firmId, choice.handlerId));
    }
    if (live.action === "read_support_attachment") {
      if (!a.display?.supportFileReview) return false;
      const { reviewSupportFile } = await import("@/lib/services/mcp-support-file");
      const { supportFile } = await import("@/lib/mcp/actions/account-requests");
      const fresh = await reviewSupportFile({ identity, grantId: a.grant_id, permissions: grant.scopes },
        supportFile.parse(a.display.supportFileReview.ref));
      return isDeepStrictEqual(fresh.display, a.display);
    }
    if (live.action === "read_draft_memo") {
      if (!a.display?.memoReview) return false;
      const { reviewDraftMemo } = await import("@/lib/services/mcp-draft-memo");
      const { draftMemo } = await import("@/lib/mcp/actions/sale-draft-requests");
      const fresh = await reviewDraftMemo({ identity, grantId: a.grant_id, permissions: grant.scopes },
        draftMemo.parse(a.display.memoReview.ref));
      return isDeepStrictEqual(fresh.display, a.display);
    }
    if (live.action === "import_existing_sale") {
      if (scope.kind === "business") {
        const selected = a.display?.clientImportReview;
        if (!selected || a.display?.importReview || scope.businessId !== identity.progressionBusinessId) return false;
        const { clientImport } = await import("../actions/sale-import");
        const { reviewClientImport } = await import("@/lib/services/mcp-client-import");
        const fresh = await reviewClientImport({ identity, grantId: a.grant_id, permissions: grant.scopes },
          clientImport.parse(selected.change));
        return live.saleId === fresh.binding.saleId && isDeepStrictEqual(fresh.display, a.display);
      }
      if (!a.display?.importReview) return false;
      const { prepareImport } = await import("@/lib/services/mcp-sale-import");
      const { saleImport } = await import("@/lib/mcp/actions/sale-import");
      const fresh = await prepareImport({ identity, grantId: a.grant_id }, saleImport.parse(a.display.importReview.change));
      return !!fresh.display && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.chainCompose) {
      if (live.action !== "send_email" || live.saleId !== a.display.chainCompose.request.saleRef) return false;
      const { currentChainComposition } = await import("@/lib/services/mcp-composed-mail");
      const fresh = await currentChainComposition({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, a.display.chainCompose.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (a.display?.chainMail) {
      if (live.action !== "send_email" || live.saleId !== a.display.chainMail.request.saleRef) return false;
      const { currentAgentMail } = await import("@/lib/services/mcp-chain-agent-mail");
      const fresh = await currentAgentMail({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, a.display.chainMail.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (a.display?.chaseReview) {
      if (live.action !== "manage_chase") return false;
      const { currentChaseReview } = await import("@/lib/services/mcp-chase-steps");
      const fresh = await currentChaseReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, a.display.chaseReview.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (a.display?.taskHandover) {
      if (live.action !== "manage_task") return false;
      const { currentTaskHandover } = await import("@/lib/services/mcp-task-requests");
      const fresh = await currentTaskHandover({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, a.display.taskHandover.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (a.display?.detailsReview) {
      const { saleRef, snapshot } = a.display.detailsReview;
      if (live.action !== "amend_sale_details" || live.saleId !== saleRef) return false;
      const { currentDetailsReview } = await import("@/lib/services/mcp-sale-setup");
      const fresh = await currentDetailsReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, saleRef);
      return fresh?.snapshot === snapshot;
    }
    if (a.display?.setupChoice) {
      if (live.action !== "amend_sale_details") return false;
      const { currentSetupChoice } = await import("@/lib/services/mcp-sale-setup");
      const fresh = await currentSetupChoice({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, a.display.setupChoice.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (live.action==="replace_buyer") {
      const selection=a.display?.replacementReview;
      if (!selection || selection.request.saleRef!==live.saleId) return false;
      const { replacementInput }=await import("../replacement-tools-canonical");
      const { reviewReplacement }=await import("@/lib/services/mcp-replacement");
      const { canAgentAccessFile }=await import("@/lib/security/agent-file-access");
      const fresh=await reviewReplacement({mcp,scope,identity,actor:{...actor,grantId:a.grant_id},baseUrl:"",permissions:grant.scopes,
        canOpen:file=>canAgentAccessFile({user:identity},file)},replacementInput.parse(selection.request));
      return isDeepStrictEqual(fresh.display,a.display);
    }
    if (live.action === "invite_to_portal") {
      const saved = a.display?.portalInvitation;
      if (!saved || saved.saleId !== live.saleId || !["invite", "resend"].includes(saved.action)) return false;
      const { preparePortalInvite } = await import("@/lib/services/mcp-invite");
      const { isMcpDeliveryLive } = await import("@/lib/services/mcp-controls");
      const { saleId, contactId, action } = saved;
      const origin = process.env.NEXTAUTH_URL ?? "https://portal.thesalesprogressor.co.uk";
      const plan = await preparePortalInvite({ saleId, contactId, action }, scope, origin, await isMcpDeliveryLive());
      return !!plan && isDeepStrictEqual(plan.display, a.display);
    }
    if (a.display?.enquiryProgress) {
      const { request } = a.display.enquiryProgress;
      if (live.action !== "manage_enquiry" || request.saleRef !== live.saleId) return false;
      const { currentEnquiryProgress } = await import("@/lib/services/mcp-enquiry-progress");
      const fresh = await currentEnquiryProgress({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (a.display?.stepReview) {
      const saleId = live.saleId;
      if (!live.action || !saleId || !["set_not_required", "reverse_milestone", "undo_milestone"].includes(live.action)) return false;
      const { stepReview } = await import("@/lib/services/mcp-step-review");
      const current = await mcp.withScope(scope, tx => stepReview(tx, scope, saleId));
      return !!current && current.snapshot === a.display.stepReview.snapshot;
    }
    if (a.display?.enquiryClose) {
      const { code, snapshot } = a.display.enquiryClose;
      const sale = live.saleId;
      if (live.action !== "confirm_milestone" || !sale) return false;
      const { enquiryCloseState } = await import("../repo/canonical-write");
      const current = await mcp.withScope(scope, tx => enquiryCloseState(tx, scope, sale, code));
      return !!current && current.snapshot === snapshot;
    }
    if (live.action === "amend_referral_fee") {
      const selection = a.display?.referralEdit;
      if (!selection || selection.request.saleRef !== live.saleId) return false;
      const { currentReferralReview } = await import("@/lib/services/mcp-referral-fees");
      const fresh = await currentReferralReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, selection.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (live.action === "professional_directory") {
      const selection = a.display?.professionalEdit;
      if (!selection || selection.request.saleRef !== live.saleId) return false;
      const { currentProfessionalReview } = await import("@/lib/services/mcp-professional-directory");
      const fresh = await currentProfessionalReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, selection.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (live.action === "contact_remove" || a.display?.partyEdit) {
      const remove = live.action === "contact_remove";
      const selection = remove ? a.display?.contactRemoval : a.display?.partyEdit;
      if ((!remove && live.action !== "record_handover") || !selection || selection.request.saleRef !== live.saleId) return false;
      const { currentPartyReview } = await import("@/lib/services/mcp-sale-parties");
      const fresh = await currentPartyReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, selection.request, remove);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (live.action === "assign_file") {
      const selection = a.display?.fileAssignment;
      if (!selection || selection.request.saleRef !== live.saleId) return false;
      const { currentAssignmentReview } = await import("@/lib/services/mcp-file-assignment");
      const fresh = await currentAssignmentReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, selection.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (live.action === "manage_sale_activity") {
      const selection = a.display?.activityChange;
      if (!selection || selection.request.saleRef !== live.saleId) return false;
      const { currentActivityReview } = await import("@/lib/services/mcp-activity-threads");
      const fresh = await currentActivityReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, selection.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (live.action === "resolve_email_suggestion") {
      const selection = a.display?.emailDecision;
      if (!selection || selection.request.saleRef !== live.saleId) return false;
      const { currentEmailDecision } = await import("@/lib/services/mcp-email-suggestions");
      const fresh = await currentEmailDecision({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, selection.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (live.action === "change_exchange_plan") {
      if (!a.display?.exchangePlan || a.display.exchangePlan.request.saleRef !== live.saleId) return false;
      const { currentExchangeReview } = await import("@/lib/services/mcp-exchange-plan");
      const fresh = await currentExchangeReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, a.display.exchangePlan.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (live.action === "reply_to_exchange_fee") {
      if (!a.display?.feeReply || a.display.feeReply.request.saleRef !== live.saleId) return false;
      const { currentFeeReply } = await import("@/lib/services/mcp-billing-adjustment");
      const fresh = await currentFeeReply({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, a.display.feeReply.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (a.display?.queueEdit) {
      if (live.action !== "manage_pending_email") return false;
      const { currentEditReview } = await import("@/lib/services/mcp-mail-preview");
      const fresh = await currentEditReview({ mcp, scope, actor: { ...actor, grantId: a.grant_id } }, a.display.queueEdit.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (a.display?.personMatch) {
      if (live.action !== "grow_chain") return false;
      const { personMatchDisplay } = await import("@/lib/services/mcp-linked-people");
      const fresh = await personMatchDisplay({ mcp, scope, actor: { ...actor, grantId: a.grant_id } },
        a.display.personMatch.request);
      return isDeepStrictEqual(fresh, a.display);
    }
    if (a.display?.writingStyleReview) {
      if (live.action !== "change_personal_settings") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_personal_settings", change: { operation:"resetWritingStyle" } });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.photoReview) {
      if (live.action !== "change_personal_settings") return false;
      const { profilePhotoRemoval } = await import("../actions/account-requests");
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const fresh = await reviewAccountChange({identity, grantId:a.grant_id,permissions:grant.scopes},
        {action:"change_personal_settings",change:profilePhotoRemoval.parse({
          operation:"removeProfilePhoto",version:a.display.photoReview.version,
        })});
      return "display" in fresh && isDeepStrictEqual(fresh.display,a.display);
    }
    if (a.display?.mailReview) {
      if (live.action !== "change_personal_settings") return false;
      const { unfiledMail, syncInbox, disconnectInbox, stopSending, senderAction } = await import("../actions/account-requests");
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_personal_settings", change: unfiledMail.or(syncInbox).or(disconnectInbox).or(stopSending).or(senderAction).parse(a.display.mailReview.change) });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.requestReview) {
      if (live.action !== "change_personal_settings") return false;
      const { taskRequest } = await import("../actions/account-requests");
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_personal_settings", change: taskRequest.parse(a.display.requestReview.change) });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.taskReview) {
      if (live.action !== "change_personal_settings") return false;
      const { privateTask } = await import("../actions/account-requests");
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_personal_settings", change: privateTask.parse(a.display.taskReview.change) });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (live.action === "change_sale_draft") {
      if (!a.display?.draftReview) return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { draftChange } = await import("@/lib/mcp/actions/sale-draft-requests");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_sale_draft", change: draftChange.parse(a.display.draftReview.change) });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.wordingReview) {
      if (live.action !== "change_business_settings") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { automatedWording } = await import("../actions/account-requests");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_business_settings", change: automatedWording.parse(a.display.wordingReview.change) });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.designReview) {
      if (live.action !== "change_business_settings") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { emailDesign } = await import("../actions/account-requests");
      const fresh = await reviewAccountChange({ identity, grantId:a.grant_id, permissions:grant.scopes },
        {action:"change_business_settings",change:emailDesign.parse(a.display.designReview.change)});
      return "display" in fresh && isDeepStrictEqual(fresh.display,a.display);
    }
    if (a.display?.signatureReview) {
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { signature, clientSignature } = await import("../actions/account-requests");
      const change = a.display.signatureReview.change;
      const request = live.action === "change_business_settings"
        ? { action: "change_business_settings" as const, change: clientSignature.parse(change) }
        : live.action === "change_personal_settings"
          ? { action: "change_personal_settings" as const, change: signature.parse(change) } : null;
      if (!request) return false;
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes }, request);
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.agencyMemberReview) {
      if (live.action !== "change_business_settings") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { agencyMemberChange, cancelTeamInvite, sendTeamInvite, progressionMemberChange } = await import("../actions/account-requests");
      const schema = a.display.agencyMemberReview.change.operation === "progressionMember" ? progressionMemberChange
        : a.display.agencyMemberReview.change.operation === "cancelTeamInvitation"
        ? cancelTeamInvite : a.display.agencyMemberReview.change.operation === "teamInvitation" ? sendTeamInvite : agencyMemberChange;
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_business_settings", change: schema.parse(a.display.agencyMemberReview.change) });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.invoiceReview) {
      if (live.action !== "change_business_settings") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { invoiceAction } = await import("../actions/account-requests");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_business_settings", change: invoiceAction.parse(a.display.invoiceReview.change) });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.feedbackReview) {
      if (live.action !== "manage_support") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { helpFeedback } = await import("../actions/account-requests");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "manage_support", change: helpFeedback.parse(a.display.feedbackReview.change) });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.connectionReview || a.display?.crmReview) {
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { connectionResponse, crmInterest } = await import("../actions/account-requests");
      const request = a.display.connectionReview
        ? { action: "change_business_settings" as const, change: connectionResponse.parse(a.display.connectionReview.change) }
        : { action: "manage_support" as const, change: crmInterest.parse(a.display.crmReview?.change) };
      if (live.action !== request.action) return false;
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes }, request);
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.portalReview) {
      if (live.action !== "change_business_settings") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const { businessChange } = await import("../actions/account-requests");
      const change = businessChange.parse(a.display.portalReview.change);
      if (change.operation !== "portal" && change.operation !== "invitationMode") return false;
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_business_settings", change });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    if (a.display?.partnerReview) {
      if (live.action !== "change_business_settings") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_business_settings", change: a.display.partnerReview.change });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    // A pending decision can outlive the client relationship or a person's
    // access. Rebuild with the signed-in owner before showing any client data.
    if (a.display?.clientReview) {
      if (live.action !== "change_business_settings") return false;
      const { reviewAccountChange } = await import("@/lib/services/mcp-account");
      const fresh = await reviewAccountChange({ identity, grantId: a.grant_id, permissions: grant.scopes },
        { action: "change_business_settings", change: a.display.clientReview.change });
      return "display" in fresh && isDeepStrictEqual(fresh.display, a.display);
    }
    return true;
  } catch {
    return false;
  }
}
