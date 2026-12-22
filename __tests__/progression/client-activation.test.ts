jest.mock("@/lib/prisma", () => ({prisma:{progressionBusiness:{findUnique:jest.fn(),update:jest.fn()}}}));
jest.mock("@/lib/stripe", () => ({isStripeConfigured:()=>true,getStripeClient:jest.fn()}));
jest.mock("@/lib/progression/business-billing",()=>({getBusinessBillingSummary:async()=>({extraMembers:2})}));
import {syncBusinessSubscription} from "@/lib/progression/business-stripe";
import {getStripeClient} from "@/lib/stripe";
import {prisma} from "@/lib/prisma";

const provider={
  customers:{retrieve:jest.fn()},
  subscriptions:{list:jest.fn(),create:jest.fn(),retrieve:jest.fn()},
  subscriptionItems:{update:jest.fn()},
  paymentMethods:{list:jest.fn()},
};
beforeEach(()=>{
  jest.resetAllMocks();
  process.env.STRIPE_PRICE_BUSINESS_BASE="base";
  process.env.STRIPE_PRICE_BUSINESS_SEAT="seat";
  (getStripeClient as jest.Mock).mockReturnValue(provider);
  (prisma.progressionBusiness.findUnique as jest.Mock).mockResolvedValue({stripeCustomerId:"fixture",stripeSubscriptionId:null});
  provider.customers.retrieve.mockResolvedValue({invoice_settings:{default_payment_method:"fixture"}});
  provider.subscriptions.list.mockResolvedValue({data:[]});
});
it("does not signal activation without an attached payment method",async()=>{
  provider.customers.retrieve.mockResolvedValue({invoice_settings:{}});
  provider.paymentMethods.list.mockResolvedValue({data:[]});
  expect(await syncBusinessSubscription("example")).toBe(false);
  expect(provider.subscriptions.create).not.toHaveBeenCalled();
});
it("distinguishes captured card from incomplete subscription, including retries",async()=>{
  const pending={id:"sub",status:"incomplete"};
  provider.subscriptions.create.mockResolvedValue(pending);
  expect(await syncBusinessSubscription("example")).toBe(false);
  provider.subscriptions.list.mockResolvedValue({data:[pending]});
  expect(await syncBusinessSubscription("example")).toBe(false);
  expect(provider.subscriptions.create).toHaveBeenCalledTimes(1);
  expect(prisma.progressionBusiness.update).not.toHaveBeenCalled();
});
it("includes paid seats on activation and updates the existing seat line on reconcile",async()=>{
  provider.subscriptions.create.mockResolvedValue({id:"sub",status:"active"});
  expect(await syncBusinessSubscription("example")).toBe(true);
  expect(provider.subscriptions.create.mock.calls[0][0].items).toEqual([{price:"base",quantity:1},{price:"seat",quantity:2}]);
  (prisma.progressionBusiness.findUnique as jest.Mock).mockResolvedValue({stripeCustomerId:"fixture",stripeSubscriptionId:"sub"});
  provider.subscriptions.retrieve.mockResolvedValue({id:"sub",status:"active",items:{data:[{id:"line",price:{id:"seat"}}]}});
  expect(await syncBusinessSubscription("example")).toBe(true);
  expect(provider.subscriptionItems.update).toHaveBeenCalledWith("line",{quantity:2});
  expect(provider.subscriptions.create).toHaveBeenCalledTimes(1);
});
