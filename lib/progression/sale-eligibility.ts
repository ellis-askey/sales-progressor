/** Combine an already authorised relationship and the server's plan decision. */
export function saleEligibility(input: {
  removed?:boolean; priced:boolean; needsCard?:boolean; salesNotice?:{title:string}|null; importOpen?:boolean
}) {
  const reason = input.removed ? "removed" : !input.priced ? "pricing" :
    input.salesNotice ? "paused" : input.needsCard ? "card" : null;
  return {reason,canAdd:!reason,canImport:!reason && input.importOpen===true,
    message:reason==="removed"?"Reinstate the agency":reason==="pricing"?"Set your pricing":
      reason==="paused"?input.salesNotice!.title:reason==="card"?"Add a payment card":""};
}
