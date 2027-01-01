// SCRIPTS_REGISTRY: local Next and Chromium MCP acceptance (ADR-025).
// Run in a dedicated checkout with node --import tsx scripts/mcp-inapp-serve.ts.
// Only the browser worker receives the temporary login, never a file or build log.
import { randomBytes } from "node:crypto";
import { statfsSync } from "node:fs";
import { freemem } from "node:os";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { createInterface } from "node:readline/promises";
import { strict as assert } from "node:assert";
import { setTimeout as wait } from "node:timers/promises";

const secret = () => randomBytes(32).toString("hex");
const host = "127.0.0.1";
async function freePort() {
  const server = createServer();
  await new Promise<void>((ok, fail) => server.once("error", fail).listen(0, host, ok));
  const address = server.address();
  assert(address && typeof address !== "string");
  await new Promise<void>(ok => server.close(() => ok()));
  return address.port;
}

function stop(child?: ChildProcess) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    } catch (error) {
      // The dev server can exit between the status check and taskkill, or
      // while Windows is visiting its workers. Verify the PID is gone. A
      // signal of zero only checks existence. Fail if it is still running.
      try { process.kill(child.pid, 0); }
      catch (probe) {
        if ((probe as NodeJS.ErrnoException).code === "ESRCH") return;
      }
      throw error;
    }
  } else child.kill("SIGTERM");
}

async function main() {
  const { startCanonicalPg } = await import("@/lib/mcp/db/canonical-harness");
  const { PrismaClient } = await import("@prisma/client");
  const { FIC } = await import("@/lib/mcp/db/seed-canonical");
  const { generateTotpSecret } = await import("@/lib/security/totp");
  const { hash } = await import("bcryptjs");
  console.log("Starting disposable MCP browser database.");
  const pg = await startCanonicalPg();
  let dev: ChildProcess | undefined;
  let browser: ChildProcess | undefined;
  const input = process.argv.includes("--interactive") ? createInterface({ input: process.stdin, output: process.stdout }) : null;
  let interrupted = false;
  const shutdown = () => {
    interrupted = true;
    input?.close();
    try { stop(browser); } finally { stop(dev); }
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  // Keep a local browser run from filling the volume during compilation
  // or screenshots. A stop is a failed test, never a successful skip.
  let lowMemory = 0;
  const reserve = setInterval(() => {
    if (interrupted) return;
    const fs = statfsSync(process.cwd());
    lowMemory = freemem() < 512 * 1024 ** 2 ? lowMemory + 1 : 0;
    if (fs.bavail * fs.bsize < 1024 ** 3 || lowMemory >= 4) {
      console.error("Local browser checks stopped to protect disk space or memory.");
      process.exitCode = 1;
      shutdown();
    }
  }, 1500);
  reserve.unref();
  try {
    assert([pg.appUrl, pg.superuserUrl, pg.mcpUrl].every(x => new URL(x).hostname === host));
    const port = await freePort();
    const baseUrl = `http://${host}:${port}`;
    const totpSecret = generateTotpSecret();
    const password = secret();
    const email = "pilot.totp@fic.example";
    let fixtureId: string;
    let claimRef: string | undefined;
    let stepRef: string | undefined;
    let quoteRef: string | undefined;
    let compareNotice: string | undefined;
    const ownerEmail = "pilot.owner@fic.example";
    const app = new PrismaClient({ datasources: { db: { url: pg.prismaAppUrl } } });
    try {
      await app.systemSetting.upsert({ where: { id: "singleton" }, update: { mcpEnabled: true, mcpDeliveryMode: "intercept" },
        create: { id: "singleton", mcpEnabled: true, mcpDeliveryMode: "intercept" } });
      await app.agency.update({ where: { id: FIC.agencyA }, data: { mcpEnabled: true } });
      const previous = await app.buyerRound.create({ data: { transactionId: FIC.saleA2, roundNumber: 1 } });
      await app.propertyTransaction.update({ where: { id: FIC.saleA2 },
        data: { status: "withdrawn", activeBuyerRoundId: previous.id } });
      await app.contact.create({ data: { propertyTransactionId: FIC.saleA2, buyerRoundId: previous.id,
        roleType: "purchaser", name: "Former Example" } });
      await app.referral.create({data:{transactionId:FIC.saleA2,buyerRoundId:previous.id,kind:"buyer_broker",
        firmNameSnapshot:"Fictional broker",status:"earned",earnedAt:new Date(),feePence:16725,vat:"plus"}});
      const pilot = await app.user.create({ data: { email, name: "TOTP Pilot", role: "director", agencyId: FIC.agencyA,
        mcpEnabled: true, canViewAllFiles: true, password: await hash(password, 10), totpSecret,
        agentPreferences: { agentBellClearedAt: new Date().toISOString(), notifications: { morningDigest: false, clientConfirmationEmails: true,
          push: { clientConfirmation: true, fileAssigned: false } } },
        totpActivatedAt: new Date(), totpBackupCodes: [] } });
      if (process.env.MCP_CHECK_FILE_MESSAGES==="1") {
        const pilotFile=await app.propertyTransaction.create({data:{id:"fic-browser-file-messages",
          agencyId:FIC.agencyA,agentUserId:pilot.id,status:"active",serviceType:"self_managed",
          propertyAddress:"8 Practice Passage"}});
        process.env.MESSAGES_PILOT_STAFF_IDS=pilot.id;
        process.env.MESSAGES_PILOT_TRANSACTION_IDS=pilotFile.id;
        process.env.MESSAGES_CLIENT_ACTIVE_TX_IDS="";
      }
      if (process.env.MCP_CHECK_MEMO_FIELDS==="1") {
        const draft="b8bdaf8f-03d8-45a1-b80b-471a4b28dd81";
        await app.saleIntake.create({data:{id:draft,authorId:pilot.id,agencyId:FIC.agencyA,workspace:"agency:"+FIC.agencyA,
          payload:{d:{id:"typed",street:"30 Trial Row",town:"Example",pc:"AB1 9CD",price:"188000",tenure:"Freehold",
            checks:["pc","price"],memo:{name:"paper.pdf",type:"application/pdf",size:100,
              path:"intake/"+pilot.id+"/"+draft+"/540541c5-3410-4b95-a052-eb8ebc7d4a2c.pdf"}},
            entry:"new",agencyId:FIC.agencyA,mail:{copies:{}},fund:"Cash",out:false}}});
      }
      if (process.env.MCP_CHECK_FIRST_SALE === "1") {
        const starter = await app.agency.create({ data: { name: "Example starter agency", mcpEnabled: true } });
        await app.user.create({ data: { email: "pilot.starter@fic.example", name: "First sale pilot",
          role: "director", agencyId: starter.id, mcpEnabled: true, canViewAllFiles: true,
          password: await hash(password, 10), totpSecret, totpActivatedAt: new Date(), totpBackupCodes: [] } });
      }
      if (process.env.MCP_CHECK_CLAIM_HISTORY === "1") {
        const file=await app.propertyTransaction.create({data:{agencyId:FIC.agencyA,agentUserId:pilot.id,status:"active",
          propertyAddress:"42 History Lane, Alderford",serviceType:"self_managed",tenure:"freehold",purchaseType:"mortgage"}});
        claimRef=file.id;
        const round=await app.buyerRound.create({data:{transactionId:file.id,roundNumber:1}});
        const chain=await app.propertyChain.create({data:{agencyId:FIC.agencyA,name:"Synthetic post-claim history"}});
        const link=await app.chainLink.create({data:{transactionId:file.id,chainId:chain.id,position:0,claimedByUserId:pilot.id,
          claimedAt:new Date(),inviteStatus:"CLAIMED"}});
        await app.propertyTransaction.update({where:{id:file.id},data:{activeBuyerRoundId:round.id,chainLinkId:link.id}});
      }
      fixtureId = pilot.id;
      if (process.env.MCP_CHECK_ADDRESS_TEST === "1") {
        const domain=await app.verifiedDomain.create({data:{agencyId:FIC.agencyA,domain:"sample-office.invalid",
          status:"verified",createdByUserId:pilot.id,sendgridDomainId:909983451,cnameRecords:[]}});
        await app.userVerifiedEmail.createMany({data:[
          {userId:pilot.id,email:"agent@sample-office.invalid",verifiedDomainId:domain.id,status:"verified",verifiedAt:new Date()},
          {userId:pilot.id,email:"pending@sample-office.invalid",verifiedDomainId:domain.id,status:"pending_inbox_check",
            verificationExpiresAt:new Date(Date.now()+900_000)},
        ]});
      }
      if (process.env.MCP_CHECK_CORRECTION==="1" || process.env.MCP_CHECK_SECTIONS==="1" || process.env.MCP_CHECK_ALERT_STATUS==="1") {
        const sample=await app.propertyTransaction.create({data:{
          agencyId:FIC.agencyA,agentUserId:pilot.id,propertyAddress:"17 Example Survey Lane",status:"active",
          progressedBy:"agent",serviceType:"self_managed",tenure:"freehold",purchaseType:"mortgage",
        }});
        stepRef=sample.id;
        if (process.env.MCP_CHECK_HUB_OPERATIONS === "1") {
          await app.enquiryTracker.create({ data: { transactionId: sample.id, currentlyWith: "buyer_solicitor",
            openedAt: new Date(Date.now() - 45 * 86400000), outstandingNote: "Private follow up" } });
        }
        if (process.env.MCP_CHECK_ALERT_STATUS === "1") {
          await app.agentPushSubscription.create({ data: {
            userId: pilot.id, endpoint: "https://example.invalid/unused/" + secret(), auth: secret(), p256dh: secret(),
            userAgent: "Private browser", lastUsedAt: new Date(),
          } });
          await app.propertyTransaction.update({ where: { id: sample.id },
            data: { clientEmailsPaused: true, pausedAt: new Date(), pausedById: pilot.id } });
        }
        const round=await app.buyerRound.create({data:{transactionId:sample.id,roundNumber:1}});
        await app.propertyTransaction.update({where:{id:sample.id},data:{activeBuyerRoundId:round.id}});
        await app.contact.create({data:{propertyTransactionId:sample.id,buyerRoundId:round.id,
          name:"Avery Example",roleType:"purchaser",isPrincipal:true}});
        if (process.env.MCP_CHECK_INITIAL_BADGE === "1") {
          const fields={agencyId:FIC.agencyA,transactionId:sample.id,createdById:pilot.id};
          await app.manualTask.createMany({data:[
            {...fields,title:"Open task"},
            {...fields,title:"Second open task"},
            {...fields,title:"Already finished",status:"done"},
            {...fields,title:"Internal work",isInternalSelfAssigned:true},
          ]});
          const due=new Date(Date.now()-86400000);
          const rule=await app.reminderRule.create({data:{name:"Unfinished file step",targetMilestoneCode:"PM9"}});
          const log=await app.reminderLog.create({data:{transactionId:sample.id,reminderRuleId:rule.id,buyerRoundId:round.id,
            status:"active",nextDueDate:due}});
          await app.chaseTask.create({data:{transactionId:sample.id,reminderLogId:log.id,buyerRoundId:round.id,dueDate:due}});
        }
        for (const code of ["PM9","PM10"]) {
          const def=await app.milestoneDefinition.findFirstOrThrow({where:{code}});
          await app.milestoneCompletion.create({data:{transactionId:sample.id,buyerRoundId:round.id,
            milestoneDefinitionId:def.id,state:code==="PM9"?"available":"locked"}});
        }
      }
      if (process.env.MCP_CHECK_TODOS==="1") {
        const fields={agencyId:FIC.agencyA,createdById:pilot.id,transactionId:FIC.saleX1,dueDate:new Date("2020-03-03")};
        await app.manualTask.createMany({data:[
          {...fields,title:"Check file title"},
          {...fields,title:"Review file progress",isReview:true},
          {...fields,title:"Concluded example",status:"done"},
        ]});
      }
      if (process.env.MCP_CHECK_TASK_UNDO==="1") {
        await app.manualTask.create({ data:{ agencyId:FIC.agencyA,createdById:pilot.id,
          title:"Overdue diary example",dueDate:new Date("2020-01-06") } });
      }
      const earlier=await app.propertyTransaction.create({data:{agencyId:FIC.agencyA,agentUserId:pilot.id,status:"draft",
        serviceType:"self_managed",progressedBy:"agent",propertyAddress:"4 Earlier Lane",purchasePrice:18500000}});
      const earlierRound=await app.buyerRound.create({data:{transactionId:earlier.id,roundNumber:1,purchasePrice:18500000}});
      await app.propertyTransaction.update({where:{id:earlier.id},data:{activeBuyerRoundId:earlierRound.id}});
      await app.negotiatorInvitation.create({data:{agencyId:FIC.agencyA,invitedByUserId:pilot.id,negotiatorName:"Team invitation",
        negotiatorEmail:"pending-team@fic.example",token:secret(),expiresAt:new Date(Date.now()+86400000)}});
      // Give the signed-in professional a self-managed file in their own Hub.
      const chainHome = await app.chainLink.findFirstOrThrow({where:{transactionId:FIC.saleX1}});
      await app.propertyTransaction.update({ where: { id: FIC.saleX1 }, data: { agentUserId: pilot.id, chainLinkId: chainHome.id } });
      await app.chainLink.create({data:{chainId:chainHome.chainId,position:chainHome.position-1,
        branchKey:chainHome.branchKey,createdByUserId:pilot.id,stubAgentName:"Neighbour example",
        stubAgentEmail:"neighbour@fic.example",stubPropertyAddress:"3 Example Close, Test town"}});
      await app.chainLink.create({data:{chainId:chainHome.chainId,position:chainHome.position+2,
        branchKey:chainHome.branchKey,createdByUserId:pilot.id,stubAgentName:"Browser Agent",stubAgencyName:"Browser Agency",
        stubAgentEmail:"browser-agent@fic.example",stubPropertyAddress:"9 Fictional Street, Test town, ZZ4 4DD"}});
      // A genuine loss above the immediate neighbour. Keep every position
      // consecutive and the unclaimed agent beside our file for mail review.
      for (const row of await app.chainLink.findMany({where:{chainId:chainHome.chainId},orderBy:{position:"desc"}})) {
        await app.chainLink.update({where:{id:row.id},data:{position:{increment:1},
          ...(row.id===chainHome.id?{claimedByUserId:pilot.id}:{})}});
      }
      const lostPurchase=await app.chainLink.create({data:{chainId:chainHome.chainId,position:0,transactionId:FIC.saleB1,
        claimedByUserId:FIC.userBDirector,withdrawalStatus:"WITHDRAWN"}});
      await app.propertyTransaction.update({where:{id:FIC.saleB1},data:{status:"withdrawn",chainLinkId:lostPurchase.id}});
      const chainNotice=await app.chainNotificationQueue.create({data:{chainId:chainHome.chainId,type:"LOST_PURCHASE",direction:"DOWNWARD",
        triggeringLinkId:lostPurchase.id,recipientLinkId:chainHome.id,recipientUserId:pilot.id,recipientEmail:email,emailSentAt:new Date()}});
      if (process.env.MCP_COMPARE_CHAIN_WITHDRAWAL === "1") {
        compareNotice=chainNotice.id;
        await app.chainNotificationQueue.create({data:{id:"fic-stale-purchase",chainId:chainHome.chainId,type:"LOST_PURCHASE",
          direction:"DOWNWARD",triggeringLinkId:lostPurchase.id,recipientLinkId:chainHome.id,
          recipientUserId:pilot.id,recipientEmail:email,emailSentAt:new Date(),createdAt:new Date(chainNotice.createdAt.getTime()-1)}});
        const transactionId=FIC.saleX1;
        await app.propertyTransaction.update({where:{id:transactionId},data:{status:"on_hold"}});
        await app.transactionHoldPeriod.create({data:{transactionId,startedAt:new Date(),startedById:pilot.id}});
        await app.enquiryTracker.create({data:{transactionId}});
        // The canonical seed also supplies one legacy PM5 log with no buyer.
        // Ordinary withdrawal cancels only this buyer's PM reminders.
        for (const code of ["PM3","PM4"]) {
          const rule=await app.reminderRule.create({data:{name:"Comparison "+code,targetMilestoneCode:code}});
          const log=await app.reminderLog.create({data:{transactionId,reminderRuleId:rule.id,buyerRoundId:FIC.roundX1,
            status:"active",nextDueDate:new Date()}});
          await app.chaseTask.create({data:{transactionId,reminderLogId:log.id,dueDate:new Date()}});
        }
      }
      await app.propertyTransaction.update({ where: { id: FIC.saleX2 }, data: { agentUserId: pilot.id, chainLinkId:"fic-link-x2",
        propertyAddress:"2 Onward Street, Alderford, ZZ2 2BB",isSharedOwnership:true,housingAssociationName:"Alder Homes" } });
      await app.contact.create({data:{propertyTransactionId:FIC.saleX2,roleType:"vendor",name:"Unneeded helper",
        isPrincipal:false,portalEligible:false,email:"helper-test@fic.example"}});
      await app.chainNodeSolicitor.create({data:{chainLinkId:lostPurchase.id,side:"buyer",sideKey:"agency:"+FIC.agencyA,
        firmName:"Prior Firm",handlerName:"Withdrawn solicitor",handlerEmail:"withdrawn@fic.example"}});
      const agentSide=await app.chainLink.findFirstOrThrow({where:{chainId:chainHome.chainId,stubAgentName:"Browser Agent"}});
      await app.chainNodeSolicitor.create({data:{chainLinkId:agentSide.id,side:"seller",sideKey:"agency:"+FIC.agencyA,
        firmName:"Review Firm",handlerName:"Review Solicitor",handlerEmail:"review-firm@fic.example"}});
      await app.clientMoveInfo.upsert({
        where: { transactionId_side: { transactionId: FIC.saleX2, side: "vendor" } },
        create: { transactionId: FIC.saleX2, side: "vendor", onwardMortgageOfferExpiry: new Date(Date.now() + 7 * 86400000) },
        update: { onwardMortgageOfferExpiry: new Date(Date.now() + 7 * 86400000) },
      });
      await app.contact.updateMany({ where: { propertyTransactionId: FIC.saleX1, roleType: "purchaser", buyerRoundId: FIC.roundX1 },
        data: { portalEligible: true, portalToken: secret() } });
      if (process.env.MCP_CHECK_ENQUIRY_PROGRESS === "1" && !compareNotice) {
        await app.enquiryTracker.create({ data: { transactionId: FIC.saleX1, currentlyWith: "seller_solicitor", openedAt: new Date(Date.now() - 86400000) } });
      }
      if (process.env.MCP_CHECK_REFERRALS === "1") {
        const broker = await app.brokerFirm.create({ data: { name: "Synthetic Onward Advice" } });
        const adviser = await app.brokerContact.create({ data: { firmId: broker.id, name: "Test Adviser" } });
        await app.propertyTransaction.update({ where: { id: FIC.saleX1 }, data: {
          onwardBrokerFirmId: broker.id, onwardBrokerContactId: adviser.id, onwardBrokerReferral: true, onwardBrokerReferralFeeVat: "inc",
        } });
      }
      const from = "pilot.correspondence@example.invalid";
      await app.outboundMessage.create({ data: {
        transactionId: FIC.saleX1, agencyId: FIC.agencyA, type: "inbound", method: "email", recipientEmail: from,
        contactIds: [], subject: "Local appointment question", content: "Could we speak about the keys?",
        providerWebhookData: { direction: "inbound", from, receivedDateTime: new Date().toISOString(),
          read: { suggestions: [{ kind: "todo", title: "Check the collection time", reason: "Asked for a call" }] } },
      } });
      // The shared seed supplies an active PM5 reminder but deliberately
      // leaves this file without steps. The Chase tab correctly filters out
      // active reminders for unavailable steps. Seed the corresponding step.
      const mortgage = await app.milestoneDefinition.findUniqueOrThrow({ where: { code: "PM5" } });
      await app.milestoneCompletion.create({ data: {
        transactionId: FIC.saleX1, buyerRoundId: FIC.roundX1, milestoneDefinitionId: mortgage.id, state: "available",
      } });
      if (process.env.MCP_CHECK_INVOICES === "1") {
        const office = await app.progressionBusiness.create({
          data: { name: "Example Progression", isTsp: false, mcpEnabled: true },
        });
        if (process.env.MCP_COMPARE_IMPORT_PRICE==="1" || process.env.MCP_CHECK_CLIENT_IMPORT==="1" || process.env.MCP_CHECK_INVOICE_ISSUE==="1") {
          if (!(await app.progressionBusiness.count({where:{isTsp:true}})))
            await app.progressionBusiness.create({data:{name:"Synthetic internal progression",isTsp:true}});
          await app.progressionBusinessClient.create({ data:{agencyId:FIC.agencyA,progressionBusinessId:office.id,
            feeModel:{type:"flat",pence:29500}} });
        }
        if (process.env.MCP_CHECK_INVOICE_ISSUE==="1") {
          await app.user.update({where:{id:pilot.id},data:{createdAt:new Date("2011-01-01")}});
          await app.propertyTransaction.create({data:{agencyId:FIC.agencyA,progressionBusinessId:office.id,
            status:"active",isDemo:false,serviceType:"outsourced",progressedBy:"progressor",propertyAddress:"28 Invoice Terrace",
            clientFeeTerms:{type:"flat",pence:30000},exchangedAt:new Date()}});
        }
        const owner = await app.user.create({ data: { email: ownerEmail, name: "Pilot Owner", role: "sales_progressor",
          progressionBusinessId: office.id, progressionBusinessRole: "owner", mcpEnabled: true,
          password: await hash(password, 10), totpSecret, totpActivatedAt: new Date(), totpBackupCodes: [] } });
        if (process.env.MCP_CHECK_CLIENT_INBOX==="1") {
          await app.imapConnection.create({data:{userId:pilot.id,email:"personal-pilot@fic.example",
            sendEnabled:process.env.MCP_CHECK_SENDER_CHOICE==="1",
            host:"fixture.invalid",encryptedPassword:"not-a-credential",lastSyncedAt:new Date("2026-10-01")}});
          if (process.env.MCP_CHECK_SENDER_CHOICE==="1") {
            await app.user.update({where:{id:pilot.id},data:{preferredSenderEmail:"personal-pilot@fic.example"}});
          }
          await app.outlookConnection.create({data:{userId:owner.id,agencyId:FIC.agencyA,email:"client-inbox@fic.example",
            microsoftUserId:"fictional-client",scope:"test",accessToken:"synthetic",refreshToken:"synthetic",
            tokenExpiresAt:new Date("2026-01-01"),needsReconnect:true,lastError:"Private service detail"}});
        }
        if (process.env.MCP_CHECK_QUOTE_LINK==="1") {
          const tsp=await app.progressionBusiness.findFirstOrThrow({where:{isTsp:true}});
          const sale=await app.propertyTransaction.create({data:{propertyAddress:"16 Quote Lane, Alderford",status:"active",
            agencyId:FIC.agencyA,agentUserId:pilot.id,progressionBusinessId:tsp.id,serviceType:"outsourced"}});
          const round=await app.buyerRound.create({data:{transactionId:sale.id,roundNumber:1}});
          await app.propertyTransaction.update({where:{id:sale.id},data:{activeBuyerRoundId:round.id}});
          await app.contact.create({data:{propertyTransactionId:sale.id,buyerRoundId:round.id,name:"Quote Buyer",
            email:"browser-quote@fic.example",roleType:"purchaser",isPrincipal:true,portalEligible:true,portalToken:secret()}});
          quoteRef=sale.id;
        }
        if (process.env.MCP_CHECK_TEAM_NOTE==="1") {
          await app.propertyTransaction.create({data:{propertyAddress:"Synthetic team route",status:"active",
            agencyId:FIC.agencyA,agentUserId:pilot.id,assignedUserId:owner.id,progressionBusinessId:office.id,serviceType:"outsourced"}});
        }
        await app.propertyTransaction.create({data:{id:"fic-browser-return",agencyId:FIC.agencyB,progressionBusinessId:office.id,
          status:"active",isDemo:false,serviceType:"outsourced",progressedBy:"progressor",propertyAddress:"14 Handback Grove",
          businessPerSaleChargedAt:new Date(),outsourcedAt:new Date()}});
        if (process.env.MCP_CHECK_BILLING_PAGES==="1") {
          await app.creditNote.create({data:{agencyId:FIC.agencyA,amountPence:1200,reason:"Local pending credit"}});
          for (const [agencyId,id] of [[FIC.agencyA,"fic-billing-history"],[FIC.agencyB,"fic-other-history"]]) {
            await app.invoice.create({data:{agencyId,id,status:"issued",monthStart:new Date("2025-12-01"),
              issuedAt:new Date("2026-01-01"),lines:{create:{kind:"in_house_fee",description:"Local record",
                amountPence:10000,totalPence:10000}}}});
          }
        }
        for (const [number, periodKey, status] of [
          ["VOID-1", "2026-09", "void"], ["OPEN-2", "2026-10", "sent"], ["PAID-3", "2026-11", "paid"],
        ]) {
          await app.clientInvoice.create({ data: {
            progressionBusinessId: office.id, agencyId: FIC.agencyA, number, periodKey, status,
            subtotalPence: 10000, totalPence: 10000, lineCount: 1, vatPence: 0,
            snapshot: process.env.MCP_CHECK_BILLING_PAGES==="1" ? {input:{
              invoiceLabel:number,periodLabel:periodKey,generatedAt:"01/12/2026",issuerName:office.name,
              issuerContact:"",agencyName:"Example agency",lines:[{date:"1 Oct",description:"Example fixture",amountPence:10000}],
              subtotalPence:10000,totalPence:10000,vatPence:0,vatActive:false,
              design:(await import("../lib/progression/invoice-design")).parseInvoiceDesign(null),
            }} : {},
            paidAt: status === "paid" ? new Date() : null,
          } });
        }
      }
      // Ensure the fixture notice is newer than the saved baseline even if
      // the machine clock did not advance during the user insert.
      await wait(30);
      await app.notification.create({ data: { userId: fixtureId, type: "solicitor_update", transactionId: FIC.saleA1,
        payload: { message: "Synthetic solicitor confirmation for the bell" } } });
      // A recipient may retain old rows after a transfer. A newer hidden
      // notification must never appear on either page or change the badge.
      await app.notification.create({ data: { userId: fixtureId, type: "solicitor_update", transactionId: FIC.saleB1,
        payload: { message: "Inaccessible sale alert fixture" } } });
    } finally {
      await app.$disconnect();
    }

    const env = { ...process.env, NODE_ENV: "development", NEXT_TELEMETRY_DISABLED: "1",
      ...(process.env.MCP_CHECK_INVOICES === "1" ? { PROGRESSION_BUSINESSES_ENABLED: "true" } : {}),
      MIGRATE_SALE_AGENCY_IDS: process.env.MCP_CHECK_IMPORT === "1" ? FIC.agencyA : "",
      NEXTAUTH_URL: baseUrl, NEXTAUTH_URL_INTERNAL: baseUrl, NEXTAUTH_SECRET: secret(), ADD_SALE_GLASS: "true",
      // Only this temporary local Next process and its disposable database.
      FUTUREGLASS_AUTHORIZED_USER_ID: process.env.MCP_CHECK_CANONICAL === "1" ? fixtureId : "",
      NEXT_PUBLIC_BASE_URL: baseUrl, MCP_PUBLIC_BASE_URL: baseUrl, MCP_TOKEN_SECRET: secret(),
      ADMIN_TOTP_ENCRYPTION_KEY: secret(), ADMIN_AUDIT_HMAC_KEY: secret(),
      DATABASE_URL: pg.prismaAppUrl, DIRECT_URL: pg.superuserUrl, MCP_DATABASE_URL: pg.mcpUrl,
      MCP_DELIVERY_MODE: "intercept", MCP_GLOBAL_DISABLE: "false", PROGRESSION_BILLING_COLLECT: "false",
      EMAIL_SANDBOX_MODE: "true", DEV_EMAIL_REDIRECT: "sink@example.invalid", SENDGRID_API_KEY: "",
      STRIPE_SECRET_KEY: "", WHATSAPP_ACCESS_TOKEN: "", VAPID_PRIVATE_KEY: "", ANTHROPIC_API_KEY: "",
      NEXT_PUBLIC_POSTHOG_KEY: "", SENTRY_DSN: "", NEXT_PUBLIC_SENTRY_DSN: "", SENTRY_AUTH_TOKEN: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "", SUPABASE_SERVICE_ROLE_KEY: "", NEXT_PUBLIC_SUPABASE_URL: "",
    };
    dev = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "dev", "--turbopack", "--hostname", host,
      "--port", String(port)], { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    // Do not forward requests, callback parameters or session details.
    const report = (chunk: Buffer) => {
      for (const line of chunk.toString().split("\n")) {
        const progress = line.match(/(Ready in|Compiling|Compiled|Module not found|Failed to compile|Runtime Error|Error: |Error \[)[^?\r\n]*/);
        if (progress && !/secret|token|credential|postgres|code=/i.test(line)) console.log(progress[0].slice(0, 140));
      }
    };
    dev.once("exit", () => {
      if (!interrupted && browser && browser.exitCode === null) {
        console.error("Local Next exited before the browser finished.");
        process.exitCode = 1;
        shutdown();
      }
    });
    dev.stdout?.on("data", report);
    dev.stderr?.on("data", report);
    // A static asset can respond while the local development server still
    // serves 404 for application routes. Probe the real route with malformed
    // JSON. It must refuse the request *before* creating any OAuth client.
    const startDeadline = Date.now() + 180_000;
    let routeReady = false;
    let unavailable = 0;
    while (Date.now() < startDeadline) {
      assert(dev.exitCode === null && !interrupted, "Local Next exited before startup");
      const response = await fetch(baseUrl + "/api/mcp/oauth/register", {
        method: "POST", redirect: "manual", headers: { "content-type": "application/json" },
        body: "{", signal: AbortSignal.timeout(30_000),
      }).catch(() => null);
      if (response && response.status !== 404) {
        assert.equal(response.status, 400, "Local registration did not reject malformed input as expected");
        const body = await response.json() as {error?: string};
        assert.equal(body.error, "invalid_request");
        routeReady = true;
        break;
      }
      if (response) {
        await response.body?.cancel();
        unavailable++;
        if (unavailable === 1) console.log("Local registration route still unavailable during startup.");
      }
      await wait(1000);
    }
    assert(routeReady, "Local OAuth registration did not become ready");
    console.log("Local registration probe rejected malformed input. Startup 404s:", unavailable);

    do {
      console.log("Running the isolated browser connection and approval test.");
      // A fresh server for the owner can keep local memory usage down. By
      // default every scenario still runs. A split run needs both reports.
      const group = process.env.MCP_BROWSER_GROUP;
      if (group && !["owner","agency","address","address-example"].includes(group)) throw new Error("Unknown browser group");
      if (group?.startsWith("address") && process.env.MCP_CHECK_ADDRESS_TEST !== "1") throw new Error("Missing address fixture");
      if (group === "address-example" && process.env.MCP_CHECK_CANONICAL !== "1") throw new Error("Missing Canonical fixture");
      if (group === "owner" && process.env.MCP_CHECK_INVOICES !== "1") throw new Error("Missing owner fixture");
      const filter = group === "address" ? ["--grep","personal address approvals"]
        : group === "address-example" ? ["--grep","personal address specimen"]
        : group ? [group === "owner" ? "--grep" : "--grep-invert", "owner ledger keeps"] : [];
      browser = spawn(process.execPath, [require.resolve("@playwright/test/cli"), "test",
        "e2e/mcp-auth-roundtrip.spec.ts", "--project=chromium", "--reporter=line", "--workers=1", ...filter], {
        windowsHide: true, stdio: ["ignore", "inherit", "inherit"],
        env: { ...env, MCP_BROWSER_FIXTURE: JSON.stringify({ email, ownerEmail, password, totpSecret, baseUrl, compareNotice, quoteRef, claimRef, stepRef, saleRef: FIC.saleX1, hubRef: FIC.saleX2, replacementRef: FIC.saleA2 }) },
      });
      const code = await new Promise<number | null>((ok, fail) => browser!.once("exit", ok).once("error", fail));
      if (interrupted) throw new Error("Local browser checks interrupted");
      if (process.env.MCP_COMPARE_IMPORT_PRICE==="1" && code===0) {
        try {
          const saved=await app.propertyTransaction.findFirstOrThrow({where:{agencyId:FIC.agencyA,isMigrated:true,
            propertyAddress:{contains:"Comparison"}},select:{purchasePrice:true,activeBuyerRound:{select:{purchasePrice:true}}}});
          console.log("Client import in TSP. Entered pounds, stored file pence, stored buyer pence",
            425000,saved.purchasePrice,saved.activeBuyerRound?.purchasePrice);
          assert.equal(saved.purchasePrice,42500000);
          assert.equal(saved.activeBuyerRound?.purchasePrice,42500000);
        } finally { await app.$disconnect(); }
      }
      if (compareNotice && code===0) {
        try {
          const transactionId=FIC.saleX1;
          const sale=await app.propertyTransaction.findUniqueOrThrow({where:{id:transactionId}});
          const warning=await app.chainNotificationQueue.findUniqueOrThrow({where:{id:compareNotice}});
          const remaining=await Promise.all([
            app.transactionHoldPeriod.count({where:{transactionId,endedAt:null}}),
            app.enquiryTracker.count({where:{transactionId,closedAt:null}}),
            app.reminderLog.count({where:{transactionId,buyerRoundId:FIC.roundX1,status:"active"}}),
            app.chaseTask.count({where:{transactionId,reminderLog:{buyerRoundId:FIC.roundX1},status:"pending"}}),
            app.chainNotificationQueue.count({where:{emailSentAt:null}}),
          ]);
          console.log("TSP withdrawal status, timestamp, open holds, enquiries, buyer reminders, tasks and queued emails",
            sale.status,!!sale.withdrawnAt,...remaining);
          assert.equal(sale.status,"withdrawn");
          assert(sale.withdrawnAt && warning.respondedAt && warning.response==="WITHDRAWN");
          assert.deepEqual(remaining,[0,0,0,0,0]);
          const logs=await app.reminderLog.findMany({where:{transactionId},select:{
            buyerRoundId:true,status:true,chaseTasks:{select:{status:true}},
          }});
          assert.equal(logs.length,3);
          assert.equal(logs.filter(l=>l.buyerRoundId===FIC.roundX1 && l.status==="cancelled" &&
            l.chaseTasks.length===1 && l.chaseTasks[0].status==="cancelled").length,2);
          assert.equal(logs.filter(l=>!l.buyerRoundId && l.status==="active" &&
            l.chaseTasks.length===1 && l.chaseTasks[0].status==="pending").length,1);
          console.log("Two current reminders and tasks cancelled. The unassigned legacy pair stayed untouched.");
          assert((await app.buyerRound.findUniqueOrThrow({where:{id:FIC.roundX1}})).chainSnapshot);
          assert.equal((await app.chainNotificationQueue.findUniqueOrThrow({where:{id:"fic-stale-purchase"}})).response,null);
        } finally { await app.$disconnect(); }
      }
      if (code === 0 || interrupted || !input) { process.exitCode = code ?? 1; break; }
      if ((await input.question("Press Enter to retry or type stop to close. ")).trim() === "stop") { process.exitCode = 1; break; }
    } while (!interrupted);
  } finally {
    clearInterval(reserve);
    process.off("SIGINT", shutdown);
    process.off("SIGTERM", shutdown);
    try { shutdown(); } finally { await pg.stop(); }
  }
}
main().catch(e => { console.error(e instanceof Error ? e.message.split("\n")[0] : "Local acceptance failed"); process.exitCode = 1; });
