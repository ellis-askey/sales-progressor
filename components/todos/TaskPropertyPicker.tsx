'use client';

import { useId, useRef, useState, type ReactNode } from "react";
import { useScrollFade } from "@/components/ui/useScrollFade";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { X } from "@phosphor-icons/react";
import { SearchField } from "@/components/ui/SearchField";
import { AnchoredPanel } from "@/components/ui/Popover";

// Mount inside the portal so the list exists when the fade first measures it.
function TaskResults({children}:{children:ReactNode}){
  const results=useRef<HTMLDivElement>(null);
  useScrollFade(results);
  return <div className="fgtd-results scroll-fade" ref={results} role="presentation">
    <div role="presentation">{children}</div>
  </div>;
}

export function TaskResultSearch<T extends {id:string}>({items,name,label,resultsLabel,value,icon,renderItem,onSelect,empty,showAll=false}:{
  items:T[]; name:(item:T)=>string; label:string; resultsLabel:string; value:string;
  icon?:(item:T)=>ReactNode; renderItem?:(item:T)=>ReactNode; onSelect:(item:T)=>void; empty:string; showAll?:boolean;
}){
  const anchor=useRef<HTMLDivElement>(null);
  const id=useId();
  const [query,setQuery]=useState("");
  const [active,setActive]=useState(false);
  const [index,setIndex]=useState(-1);
  const term=query.trim().toLowerCase();
  const open=active && (showAll || !!term);
  const matches=open?items.filter(item=>name(item).toLowerCase().includes(term)).slice(0,showAll?50:10):[];
  function choose(item:T){
    setActive(false);
    setQuery("");
    setIndex(-1);
    onSelect(item);
  }
  return <div ref={anchor} className="fgtd-result-search">
    <SearchField futureGlass autoFocus={showAll} ariaLabel={label} placeholder={label} value={query}
      onChange={text=>{setQuery(text);setIndex(-1);setActive(true)}}
      inputProps={{role:"combobox",autoComplete:"off","aria-autocomplete":"list","aria-expanded":open,
        "aria-controls":open?id:undefined,"aria-activedescendant":matches[index]?id+index:undefined,
        onFocus:()=>setActive(true),onClick:()=>setActive(true),onKeyDown:event=>{
          if(event.nativeEvent.isComposing)return;
          if(event.key==="Tab"){setActive(false);return}
          if(event.key==="Escape" && open){event.preventDefault();event.stopPropagation();setActive(false);return}
          if(event.key==="Enter"){
            event.preventDefault();
            const item=matches[index<0?0:index];
            if(item)choose(item);
          }
          if(event.key==="ArrowDown" || event.key==="ArrowUp"){
            event.preventDefault();
            setActive(true);
            if(!matches.length)return;
            const next=event.key==="ArrowDown"?(index+1)%matches.length:index<=0?matches.length-1:index-1;
            setIndex(next);
            document.getElementById(id+next)?.scrollIntoView({block:"nearest"});
          }
        }}}/>
    <AnchoredPanel anchorRef={anchor} open={open} onClose={()=>setActive(false)} matchWidth bare placement="bottom-start">
      <div id={id} role="listbox" aria-label={resultsLabel} className="fg-choice-options fg-choice-menu-subtle"><TaskResults>
        {matches.map((item,i)=><button type="button" role="option" tabIndex={-1} aria-selected={item.id===value}
          data-current={index===i} id={id+i} key={item.id} className="ui-pop-pick"
          onMouseDown={event=>event.preventDefault()} onClick={()=>choose(item)}>
          {renderItem ? renderItem(item) : <>{icon?.(item)}<span>{name(item)}</span></>}
        </button>)}
        {!matches.length && <div role="status">{empty}</div>}
      </TaskResults></div>
    </AnchoredPanel>
  </div>;
}

type TaskProperty = { id: string; propertyAddress: string; photoUrl?: string | null };

function PropertyLabel({file}:{file:TaskProperty}) {
  const [street,...rest]=file.propertyAddress.split(",");
  const place=rest.join(",").trim();
  return <><PropertyThumb size={32} photoUrl={file.photoUrl}/>
    <span className="fgtd-address"><strong>{street}</strong>{place && <small>{place}</small>}</span></>;
}

export function TaskPropertyPicker({ files, value, onChange }: {
  files: TaskProperty[];
  value: string;
  onChange: (id: string) => void;
}) {
  const selected=files.find(file=>file.id===value);
  return <div className="fgtd-property-picker">
    {!selected && <TaskResultSearch label="Find a property" resultsLabel="Matching properties" value={value} items={files}
      name={file=>file.propertyAddress} renderItem={file=><PropertyLabel file={file}/>} empty="No matching properties" onSelect={file=>onChange(file.id)}/>}
    {selected && <button type="button" className="hw-quiet fgtd-linked" aria-label={"Remove "+selected.propertyAddress} onClick={()=>onChange("")}>
      <PropertyLabel file={selected}/><X size={14}/></button>}
  </div>;
}
