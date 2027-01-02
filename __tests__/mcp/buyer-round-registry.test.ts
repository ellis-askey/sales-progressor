/** @jest-environment node */
import { Prisma, type PropertyTransaction } from "@prisma/client";

// Phase 4 D-4. A new field must be deliberately classified before it can ship.
// The open-review group is a release gate, never an allow-list for relisting.
const fields = {
  propertyOrSeller: [
    "id", "propertyAddress", "agencyId", "agentUserId", "originalAgentUserId",
    "progressionBusinessId", "progressedBy", "serviceType", "outsourcedAt", "tenure",
    "isShareOfFreehold", "hasManagementPack", "isSharedOwnership", "housingAssociationName",
    "housingAssociationContactName", "housingAssociationEmail", "housingAssociationPhone",
    "agentFeeAmount", "agentFeePercent", "agentFeeIsVatInclusive", "notes",
    "introCallVendorCompletedAt", "introCallVendorCompletedById", "introCallVendorNotes",
    "introCallVendorNotesAt", "vendorSolicitorFirmId", "vendorSolicitorContactId",
    "onwardBrokerFirmId", "onwardBrokerContactId", "onwardBrokerReferralFee",
    "onwardBrokerReferralFeeVat", "onwardBrokerReferralFeeReceived", "onwardBrokerReferral",
    "isMigrated", "migratedAt", "migrationIdempotencyKey", "migrationFinalizedAt",
    "claimedInProgress", "isDemo", "demoExpiresAt", "demoKind", "whatsappSellerGroupUrl",
    "photoStoragePath", "photoUploadedAt", "photoReminderDismissedAt", "vendorEmailsPaused",
    "vendorSolicitorEmailsPaused", "vendorSolicitorEmailsPausedUntil", "onwardBrokerEmailsPaused",
    "onwardBrokerEmailsPausedUntil", "suppressPortalConfirmEmails", "suppressPortalConfirmEmailsSetAt",
    "suppressPortalConfirmEmailsSetById", "portalKeyDatesOverrideVendor", "portalKeyDatesOverrideSetAt",
    "portalKeyDatesOverrideSetById", "chaseRuleSnapshot", "freeOnExchange", "exchangedAt",
    "keysReleasedAt", "billedAtExchange", "businessPerSaleChargedAt", "businessPerSaleInvoicedAt",
    "heldPendingCardAt", "priceAtExchange", "clientFeeTerms", "serviceTypeAtExchange",
    "freeReason", "pricingVersion", "firstOutsourcedFree", "createdAt", "updatedAt",
    "chainLinkId", "followupNudgesDisabled",
  ],
  viaRelistStep9: [
    "assignedUserId", "assignedAt", "replyToken", "clientDepositGBP", "clientMortgageGBP",
    "clientFirstTimeBuyer", "clientAdditionalProperty", "clientCompletionFundsSent",
    "clientOtherFundsSentGBP", "bookedSurveyorName", "surveyLevel", "bookedSurveyorEmail",
    "bookedSurveyorPhone", "bookedValuerName", "overridePredictedDate", "completionDate",
    "introCallPurchaserNotes", "introCallPurchaserNotesAt",
    "fallThroughReason", "introCallPurchaserCompletedAt", "introCallPurchaserCompletedById",
    "purchaserSolicitorFirmId", "purchaserSolicitorContactId", "brokerFirmId", "brokerContactId",
    "brokerReferralFee", "brokerReferralFeeReceived", "purchaserBrokerReferral", "whatsappGroupInviteUrl",
    "whatsappBuyerGroupUrl", "clientEmailsPaused", "purchaserEmailsPaused", "purchaserSolicitorEmailsPaused",
    "purchaserSolicitorEmailsPausedUntil", "buyerBrokerEmailsPaused", "buyerBrokerEmailsPausedUntil",
    "enquiryChasePaused", "portalKeyDatesOverridePurchaser",
  ],
  viaRecalculationOrReferralRules: [
    "activeBuyerRoundId", "status", "expectedExchangeDate", "purchasePrice", "purchaseType",
    "twelveWeekTarget", "referredFirmId", "referralFee", "referralFeeReceived", "lastActivityAt",
  ],
  reviewBeforeMcpRelist: [
    "introCallCompletedAt", "introCallCompletedById",
    "predictedExchangeDate", "exchangeReminderSnoozedUntil", "withdrawalReason", "chainSetupPending",
    "withdrawnAt", "chainReconnectPending", "noChainNeededAt", "noChainNeededById", "pausedAt", "pausedById",
    "referralFeeVat", "brokerReferralFeeVat", "exchangeDayStartedAt", "exchangeDayCancelledAt",
    "exchangeDayMorningEmailAt", "exchangeDayMiddayEmailAt", "exchangeDayAfternoonEmailAt",
    "exchangeDayClientMorningEmailAt", "exchangeDayClientAuthorityEmailAt",
  ],
} satisfies Record<string, Array<keyof PropertyTransaction>>;

const rounds = {
  Appointment: "buyer-specific appointment binding, retained for history",
  IntroductionSideState: "side and buyer round, with separate replacement notes",
  BuyerRoundIntroArchive: "private outgoing notes only",
  PriceHistory: "history", Contact: "active contact filter", PortalMessage: "active conversation",
  Conversation: "conversation history", Referral: "applyRelistReferralRules",
  MilestoneCompletion: "milestoneScopeWhere", MilestoneAvailabilityEvent: "historical stamp",
  ExchangePredictionHistory: "historical stamp", ReminderLog: "cancel or keep by side",
  ChaseTask: "cancel by round and definition", OutboundMessage: "history and live activity filter",
  TransactionDocument: "file or active buyer", ClientChaseState: "reset purchaser state",
} satisfies Partial<Record<Prisma.ModelName, string>>;

it("classifies every sale scalar exactly once, including enum fields", () => {
  const model = Prisma.dmmf.datamodel.models.find(m => m.name === "PropertyTransaction")!;
  expect(Object.values(fields).flat().sort()).toEqual(model.fields.filter(f => f.kind !== "object").map(f => f.name).sort());
});
it("identifies every model that carries a buyer round, including stamps without relations", () => {
  const owners = Prisma.dmmf.datamodel.models.filter(m => m.fields.some(f => f.name === "buyerRoundId"));
  expect(Object.keys(rounds).sort()).toEqual(owners.map(m => m.name).sort());
});
