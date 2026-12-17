"use client";

// The Sales-tab action row on a client's workspace: "Add a sale" and "Bring in a
// sale", gated once collection is live (needs a card, or paused when overdue), plus
// a standing prompt. Hosts the add-a-card / message modal and the bring-in drawer.
// This page is owner-only, so the gate is resolved server-side with isOwner=true.

import {SalePathways} from "./SalePathways";
import {saleEligibility} from "@/lib/progression/sale-eligibility";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, ArrowRight } from "@/components/icons/ph";
import { useAgentToast } from "@/components/agent/AgentToaster";
import type { MilestoneDefinitionLite } from "@/components/milestones/ReconcileMilestonePicker";
import { AddCardGateModal, type CardGatePreview, type GateNotice } from "./AddCardGateModal";
import { BringInSaleDrawer } from "./BringInSaleDrawer";

import { Button as ArcButton } from "@/components/arc/button/button";
export function BusinessSalesActions({
  demo,
  future = false,
  compact = false,
  launch = false,
  agencyId,
  needsCard = false,
  salesNotice = null,
  publishableKey,
  milestoneDefinitions,
  migrationWindow,
  cardGatePreview = null,
}: {
  demo?: (message:string)=>void;
  future?: boolean;
  compact?: boolean;
  launch?:boolean;
  agencyId: string;
  needsCard?: boolean;
  salesNotice?: GateNotice | null;
  publishableKey: string;
  milestoneDefinitions: MilestoneDefinitionLite[];
  migrationWindow: { open: boolean; hoursLeft: number; everStarted: boolean };
  cardGatePreview?: CardGatePreview | null;
}) {
  const router = useRouter();
  const { toast } = useAgentToast();
  const [cardOpen, setCardOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const eligibility=saleEligibility({priced:true,needsCard,salesNotice,importOpen:migrationWindow.open});
  const gated = !eligibility.canAdd;

  function addSale() {
    if (gated) { setCardOpen(true); return; }
    if(demo){demo("Add sale");return}
    router.push(`/agent/transactions/new?clientAgencyId=${agencyId}`);
  }
  function bringIn() {
    if (!migrationWindow.open) {
      toast.info("Your migration window has closed. Contact support to bring in more sales.");
      return;
    }
    if (gated) { setCardOpen(true); return; }
    setDrawerOpen(true);
  }

  return (
    <>
      {future && gated ? <div className="fa-stack"><p>{salesNotice?.body??"Add a card to activate your plan."}</p><div>{salesNotice ? salesNotice.actionHref && <a className="hw-quiet" href={salesNotice.actionHref}>{salesNotice.actionLabel}</a> : <ArcButton variant="secondary" onClick={()=>setCardOpen(true)}>Add card</ArcButton>}</div></div> : gated && (
        salesNotice ? (
          <div className="bsa-prompt bsa-warn">
            <span className="bsa-i bsa-iw" aria-hidden>!</span>
            <span className="bsa-ptxt"><b>{salesNotice.title}.</b> {salesNotice.body}</span>
            {salesNotice.actionHref && (
              <a href={salesNotice.actionHref} className="bsa-pbtn bsa-pbtnw">{salesNotice.actionLabel ?? "Continue"} <ArrowRight size={12} weight="bold" /></a>
            )}
          </div>
        ) : (
          <div className="bsa-prompt">
            <span className="bsa-i" aria-hidden>i</span>
            <span className="bsa-ptxt"><b>Billing isn&rsquo;t set up yet.</b> Add a card to activate your plan. We&rsquo;ll only start charging once it&rsquo;s on file.</span>
            <button type="button" className="bsa-pbtn" onClick={() => setCardOpen(true)}>Add card <ArrowRight size={12} weight="bold" /></button>
          </div>
        )
      )}

      {launch&&!gated?<SalePathways add={addSale} bring={eligibility.canImport?bringIn:undefined}/>:future ? <div className="fa-actions">{eligibility.canImport&&<ArcButton size={compact?"sm":"md"} variant={compact?"ghost":"secondary"} onClick={bringIn}>Bring in a sale</ArcButton>}{!gated&&<ArcButton size={compact?"sm":"md"} variant="accountPrimary" onClick={addSale}><Plus size={16}/> Add sale</ArcButton>}</div> : <div style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="agent-btn agent-btn-primary agent-btn-sm" onClick={addSale}>
          <Plus size={14} weight="bold" /> Add a sale
        </button>
        <button type="button" className="agent-btn agent-btn-neutral agent-btn-sm" onClick={bringIn}>
          Bring in a sale
        </button>
      </div>}

      {cardOpen && <AddCardGateModal demo={!!demo} glass={future} publishableKey={publishableKey} preview={cardGatePreview} notice={salesNotice} onClose={() => { setCardOpen(false); if(!demo)router.refresh(); }} />}
      {drawerOpen && (
        <BringInSaleDrawer demo={demo?"ready":undefined} glass={future}
          agencyId={agencyId}
          milestoneDefinitions={milestoneDefinitions}
          hoursLeft={migrationWindow.hoursLeft}
          onClose={() => setDrawerOpen(false)}
        />
      )}

      <style>{`
        .bsa-prompt { display: flex; align-items: center; gap: 11px; padding: 11px 14px; border-radius: 13px; margin-bottom: 14px; background: rgba(61,122,184,0.09); border: 1px solid rgba(61,122,184,0.28); }
        .bsa-prompt.bsa-warn { background: rgba(199,62,62,0.09); border-color: rgba(199,62,62,0.28); }
        .bsa-i { flex-shrink: 0; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-size: 11px; font-weight: 800; color: #fff; background: var(--agent-info, #3D7AB8); }
        .bsa-i.bsa-iw { background: var(--agent-danger, #C73E3E); }
        .bsa-ptxt { font-size: 12.5px; color: var(--agent-text-secondary); line-height: 1.5; }
        .bsa-ptxt b { color: var(--agent-text-primary); font-weight: 650; }
        .bsa-pbtn { margin-left: auto; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px; font-size: 12.5px; font-weight: 700; color: var(--agent-info, #3D7AB8); background: none; border: none; cursor: pointer; white-space: nowrap; text-decoration: none; }
        .bsa-pbtn.bsa-pbtnw { color: var(--agent-danger, #C73E3E); }
        .bsa-pbtn:hover { text-decoration: underline; }
      `}</style>
    </>
  );
}
