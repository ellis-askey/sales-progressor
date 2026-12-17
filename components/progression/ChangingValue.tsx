"use client";
import {useEffect,useRef,type ReactNode} from "react";
import {motionTokens} from "@/components/arc/lib/motion-tokens";
import {useClientReducedMotion} from "./useClientMotion";

export function ChangingValue({value,children}:{value:number;children:ReactNode}){
  const element=useRef<HTMLDivElement>(null);
  const previous=useRef(value);
  const reduced=useClientReducedMotion();
  useEffect(()=>{
    const changed=previous.current!==value;
    previous.current=value;
    if(!changed||reduced)return;
    const animation=element.current?.animate(
      [{filter:"blur("+motionTokens.blur.subtle+"px)",opacity:.65},{filter:"blur(0px)",opacity:1}],
      {duration:motionTokens.duration.considered*1000,easing:"cubic-bezier("+motionTokens.ease.standard.join(",")+")"}
    );
    return ()=>animation?.cancel();
  },[value,reduced]);
  return <div ref={element} className="cx-value">{children}</div>;
}
