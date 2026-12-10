export function activeClientPortfolioWhere(businessId: string, agencyId?: string) {
  return {
    progressionBusinessId: businessId,
    status: "active",
    isDemo: false,
    ...(agencyId ? { agencyId } : {}),
  } as const;
}
