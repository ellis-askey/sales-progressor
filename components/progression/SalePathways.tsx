"use client";

import { CaretRight } from "@phosphor-icons/react";
import { buttonClasses } from "@/components/arc/button/button";
import "./first-sale.css";

// Shared linework for the agreement and the two stages of a property file.
export function FileDrawing({kind}:{kind:"agreement"|"new"|"existing"}){
  const contract=kind==="agreement",adding=kind==="new";
  return <svg className="fs-file" viewBox="0 0 116 88" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M6 79h104" opacity=".26"/>
    <g transform="rotate(-9 45 48)">
      <path d="M18 13h47l10 10v50H18z" className="fs-paper"/>
      <path d="M24 20h24m-24 6h16m-16 6h34m-34 6h16" opacity=".38"/>
    </g>
    <g className="fs-sheet">
      <path d="M31 7h48l13 13v59H31z" className="fs-paper"/>
      <path d="M79 7v13h13" opacity=".65"/>
      {contract?<><path d="M40 18h21m-21 5h12" className="fs-ink" strokeWidth="2.6"/>
        <path d="M40 32h42m-42 6h31m-31 9h42m-42 6h21M40 71h29" opacity=".5"/>
        <path d="M41 68c11-20 9-3 5 1s5-9 7-5-1 5 5 2l6-1" className="fs-ink"/>
        <path d="M76 65l20-29 6 4-20 29-9 6z" className="fs-paper"/><path d="M94 39l6 4M76 65l6 4" className="fs-ink"/>
      </>:<>
        <path d="M40 17h14m-14 5h8M38 59h46M40 64h23m-23 6h16" opacity=".48"/>
        <path d="M39 44l15-15h18l13 15H69L54 29M43 41v18m23-18v18m15-15v15M50 59V47h8v12m13-9h5v4h-5zM54 38v3" />
        {!adding&&<path d="M38 70h31m-31-6h27" className="fs-ink"/>}
      </>}
    </g>
    {!contract&&<g className="fs-stamp">
      {adding?<><circle cx="89" cy="64" r="15" fill="currentColor"/><path d="M82 64h14m-7-7v14" stroke="var(--agent-surface-elevated)" strokeWidth="2.5"/></>:
        <><path d="M72 47h32v30H72z" className="fs-paper"/>
        <path d="M77 55l2 2 4-5m-6 12l2 2 4-5" strokeWidth="2"/>
        <path d="M88 55h10m-10 9h10m-21 7h21" stroke="var(--agent-text-secondary)" opacity=".7"/></>}
    </g>}
  </svg>
}

export function SalePathways({add,bring}:{add:()=>void;bring?:()=>void}){
  return <div className="fs-pathways">
    {([["new","Add a sale","For a newly agreed property.",add],["existing","Bring in a sale","For a sale already underway.",bring]] as const).map(([kind,title,text,open])=>open&&
      <button key={kind} type="button" data-file={kind} className={buttonClasses({variant:"secondary",className:"fs-choice"})} onClick={open}>
        <FileDrawing kind={kind}/>
        <span className="fs-copy"><strong>{title}</strong><span>{text}</span></span>
        <CaretRight size={16} className="fs-arrow" aria-hidden/>
      </button>)}
  </div>
}
