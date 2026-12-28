"use client";
import "./document-viewer.css";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { CaretLeft, CaretRight, Minus, Plus, ArrowsOutSimple, ArrowsInSimple, DownloadSimple } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";

function PdfPage({ pdf, index, fail }) {
  const canvas = useRef(null);
  const [text, setText] = useState(null);
  useEffect(() => {
    let task, cancelled = false;
    const el = canvas.current;
    el.hidden = true;
    pdf.getPage(index + 1).then(async page => {
      if (cancelled) return;
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2000 / size.width, 3000 / size.height) });
      el.width = viewport.width;
      el.height = viewport.height;
      task = page.render({ canvas: el, viewport });
      await task.promise;
      if (cancelled) return;
      el.hidden = false;
      setText("");
      page.getTextContent().then(({items}) => {
        if (!cancelled) setText(items.map(item => item.str).join(" "));
      }).catch(() => {});
    }).catch(() => { if (!cancelled) fail(true); });
    return () => { cancelled = true; task?.cancel(); };
  }, [pdf, index, fail]);
  return <>
    {text === null && <div role="status" className="doc-loading">Opening page {index + 1}…</div>}
    <canvas hidden ref={canvas} role="img" aria-label={"Page " + (index + 1)} />
    {text && <div className="doc-text">{text}</div>}
  </>;
}

export function DocumentViewer({ file, read, pages, initial = 0, initiallyExpanded = false, renderPage }) {
  const [url, setUrl] = useState("");
  const [original, setOriginal] = useState("");
  const [pdf, setPdf] = useState(null);
  const [index, page] = useState(initial);
  const [zoom, scale] = useState(1);
  const [large, expand] = useState(initiallyExpanded);
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const view = useRef(null);
  const pinch = useRef(null);
  const anchor = useRef(null);
  const reader = useRef(read);
  reader.current = read;
  useEffect(() => {
    let active = true, local;
    const abort = new AbortController();
    async function open() {
      if (!file.path && !(file instanceof Blob)) {
        if (!pages) fail(true);
        return;
      }
      let blob = file;
      if (file.path) {
        let response;
        for (let attempt = 0; attempt < 2; attempt++) {
          const link = await reader.current(file.path);
          if (!link) throw Error("Missing document URL");
          if (!active) return;
          try {
            response = await fetch(link, { signal: abort.signal });
          } catch (err) {
            // Some providers allow opening the file but block cross-origin previews.
            if (active) setOriginal(link);
            throw err;
          }
          if (![401, 403].includes(response.status)) break;
        }
        if (!response.ok) throw Error();
        blob = await response.blob();
      }
      if (active) {
        local = URL.createObjectURL(blob);
        setUrl(local);
      }
    }
    open().catch(()=>{if(active && !pages) fail(true);});
    return () => {active=false;abort.abort();if(local) URL.revokeObjectURL(local);};
  }, [file.path, pages, attempt]);
  const photo = file.type?.startsWith("image/");
  const count = pages || pdf?.numPages || (photo && url ? 1 : 0);
  useEffect(() => {
    if (!url || photo || pages) return;
    let task, cancelled = false;
    const abort = new AbortController();
    async function load() {
      const path = "/add-sale/read/pdf.js";
      const engine = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ path);
      if (cancelled) return;
      engine.GlobalWorkerOptions.workerSrc = new URL("/add-sale/read/pdf.worker.js", location.href).href;
      const response = await fetch(url, { signal: abort.signal });
      if (!response.ok) throw Error();
      const data = await response.arrayBuffer();
      if (cancelled) return;
      task = engine.getDocument({data, isEvalSupported:false, useWasm:false, enableXfa:false, maxImageSize:16000000});
      const doc = await task.promise;
      if (!cancelled) setPdf(doc);
    }
    load().catch(() => { if (!cancelled) fail(true); });
    return () => { cancelled = true; abort.abort(); task?.destroy(); };
  }, [url, photo, pages, attempt]);
  useLayoutEffect(() => {
    const box = view.current;
    const mark = box.querySelector(".flagged");
    if (mark) mark.scrollIntoView({block:"center",inline:"center"});
    else box.scrollTo(0,0);
  }, [index, count]);
  // Keep the inspected point under the fingertips or at the viewport centre.
  function resize(value, touches) {
    const box = view.current;
    const sheet = box.querySelector(".doc-page");
    const next = Math.max(1, Math.min(4, value));
    if (!sheet || next === zoom) return;
    const bounds = box.getBoundingClientRect();
    const rect = sheet.getBoundingClientRect();
    const x = touches ? (touches[0].clientX + touches[1].clientX) / 2 : bounds.left + box.clientWidth / 2;
    const y = touches ? (touches[0].clientY + touches[1].clientY) / 2 : bounds.top + box.clientHeight / 2;
    anchor.current = { x: x - rect.left, y: y - rect.top, ratio: next / zoom };
    scale(next);
  }
  useLayoutEffect(() => {
    if (!anchor.current) return;
    const { x, y, ratio } = anchor.current;
    anchor.current = null;
    view.current.scrollBy(x * (ratio - 1), y * (ratio - 1));
  }, [zoom]);
  function keydown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || error || !count) return;
    switch (e.key) {
      case "ArrowLeft": page(Math.max(index - 1, 0)); break;
      case "ArrowRight": page(Math.min(index + 1, count - 1)); break;
      case "Home": page(0); break;
      case "End": page(count - 1); break;
      case "=": case "+": resize(zoom + .25); break;
      case "-": resize(zoom - .25); break;
      case "0": resize(1); break;
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
  }
  const distance = touches => Math.hypot(touches[0].clientX-touches[1].clientX,touches[0].clientY-touches[1].clientY);
  const icon = (label, Icon, action, disabled) => (
    <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" type="button" aria-label={label} title={label} onClick={action} disabled={disabled}><Icon size={18}/></button>
  );
  return <div className="sale-doc" onKeyDown={keydown} data-expanded={large}>
    <div className="doc-info">
      <span>{photo ? file.type.split("/")[1].toUpperCase() : pages ? "Memorandum of sale" : "PDF"}
      {file.size ? " · " + Math.ceil(file.size/1024) + " KB" : ""}</span>
      {url && <a href={url} download={file.name} target="_blank" rel="noopener noreferrer"><DownloadSimple size={16}/> Download</a>}
    </div>
    <div ref={view} className="doc-pages" tabIndex={0} aria-label="Document preview"
      onTouchStart={e=>{if(e.touches.length===2)pinch.current=distance(e.touches)/zoom;}}
      onTouchMove={e=>{if(e.touches.length===2 && pinch.current)resize(distance(e.touches)/pinch.current,e.touches);}}
      onTouchEnd={()=>{pinch.current=null;}}>
      {error ? <div className="doc-status" role="alert"><strong>Preview unavailable</strong>
        {original && <a href={original} target="_blank" rel="noopener noreferrer">Open original</a>}
        {url ? "Download the file to open it on your device." : "Check your connection and try again."}
        <Button variant="secondary" onClick={()=>{page(0);scale(1);setOriginal("");setPdf(null);setUrl("");fail(false);retry(n=>n+1);}}>Try again</Button>
      </div> : !count ? <div className="doc-status" role="status">Opening document…</div> :
        <div className="doc-page" style={{width:zoom*100+"%"}}>
          {renderPage ? renderPage(index) : photo ? <img src={url} alt={file.name} onError={()=>fail(true)}/> :
            <PdfPage key={index} pdf={pdf} index={index} fail={fail}/>}
        </div>}
    </div>
    {!!count && !error && <div className="doc-tools" role="group" aria-label="Document controls">
      {count>1 && <>{icon("Previous page",CaretLeft,()=>page(index-1),!index)}
        <span aria-live="polite">{index+1} / {count}</span>
        {icon("Next page",CaretRight,()=>page(index+1),index===count-1)}</>}
      {icon("Zoom out",Minus,()=>resize(zoom-.25),zoom<=1)}
      <button type="button" aria-label="Fit width" onClick={()=>resize(1)}>{Math.round(zoom*100)}%</button>
      {icon("Zoom in",Plus,()=>resize(zoom+.25),zoom>=4)}
      <span className="doc-expand">{icon(large?"Restore size":"Expand",large?ArrowsInSimple:ArrowsOutSimple,()=>expand(!large))}</span>
    </div>}
  </div>;
}
