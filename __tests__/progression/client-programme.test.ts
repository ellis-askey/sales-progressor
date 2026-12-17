import { assignedClientFee, validPricingDraft } from "@/lib/progression/client-fees";
import { saleEligibility } from "@/lib/progression/sale-eligibility";
import { billingMonthRange } from "@/lib/billing/period";

describe("assigned client pricing", () => {
  const sale = {purchasePrice:30000000, priceAtExchange:40000000, tenure:"leasehold"};
  it.each([
    [{type:"flat",pence:30000},30000],
    [{type:"percent",bps:15},60000],
    [{type:"tenure",freeholdPence:30000,leaseholdPence:45000},45000],
    [{type:"tiered",bands:[{uptoPence:35000000,pence:35000},{uptoPence:null,pence:55000}]},55000],
    [null,null],
    [{type:"flat",pence:0},0],
  ])("uses captured terms %j", (clientFeeTerms, expected) => {
    expect(assignedClientFee({...sale,clientFeeTerms})).toBe(expected);
  });
  it("distinguishes unavailable from zero and uses the agreed price before exchange",()=>{
    const s={...sale,priceAtExchange:null,clientFeeTerms:{type:"percent",bps:15}};
    expect(assignedClientFee(s)).toBe(45000);
    expect(assignedClientFee({...s,purchasePrice:null})).toBeNull();
    expect(assignedClientFee({...s,priceAtExchange:0})).toBe(0);
    expect(validPricingDraft({type:"flat",pence:NaN})).toBe(false);
    expect(validPricingDraft({type:"tiered",bands:[{uptoPence:4,pence:1},{uptoPence:3,pence:2}]})).toBe(false);
  });
});
it("uses London calendar boundaries on both clock changes",()=>{
  expect(billingMonthRange(new Date("2026-03-29"))).toEqual({start:new Date("2026-03-01T00:00Z"),end:new Date("2026-03-31T23:00Z")});
  expect(billingMonthRange(new Date("2026-10-25"))).toEqual({start:new Date("2026-09-30T23:00Z"),end:new Date("2026-11-01T00:00Z")});
});
it("keeps migration availability independent of permission to add",()=>{
  const ready={priced:true,importOpen:true};
  for(const restriction of [{removed:true},{priced:false},{needsCard:true},{salesNotice:{title:"Paused"}}]){
    expect(saleEligibility({...ready,...restriction})).toMatchObject({canAdd:false,canImport:false});
  }
  expect(saleEligibility(ready)).toMatchObject({canAdd:true,canImport:true});
  expect(saleEligibility({...ready,importOpen:false})).toMatchObject({canAdd:true,canImport:false});
});
