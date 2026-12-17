"use client";
import {useState} from "react";
import {CaretLeft,CaretRight} from "@phosphor-icons/react";
import {GlassDrawer} from "@/components/ui/GlassDrawer";
import {Button} from "@/components/arc/button/button";
import "./client-instruments.css";

type Group<T>={heading:string;entries:[T,string][]};
export function SettingsDirectory<T extends string>({label,groups,value,onSelect}:{label:string;groups:Group<T>[];value:T;onSelect:(key:T)=>void}){
  const [open,set]=useState(false);
  const nav=<nav className="ci-nav" aria-label={label}>
    {groups.map(group=><div key={group.heading}><strong>{group.heading}</strong>
      {group.entries.map(([key,title])=><button type="button" key={key} aria-current={value===key?"page":undefined}
        onClick={()=>{set(false);if(key!==value)onSelect(key)}}>{title}<CaretRight size={13}/></button>)}
    </div>)}
  </nav>;
  return <>
    <aside className="ci-side">{nav}</aside>
    <div className="ci-back"><Button variant="ghost" size="sm" onClick={()=>set(true)}><CaretLeft size={14}/>{label}</Button></div>
    <GlassDrawer mode="side" title={label} open={open} onClose={()=>set(false)}>{open&&nav}</GlassDrawer>
  </>
}