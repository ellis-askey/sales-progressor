 "use client";
import {Button} from "@/components/arc/button/button";
import "@/components/focus/client-care/care.css";
export default function ErrorView({reset}:{reset:()=>void}){return <div className="cc-page cc-live"><div className="cc-card cc-empty" role="alert">Couldn’t load client care.<Button onClick={reset}>Try again</Button></div></div>}
