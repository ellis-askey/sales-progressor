export function CareSkeleton(){
  return <div className="cc-grid cc-loading" data-detail="false" role="status" aria-label="Loading client care">
    <section className="cc-card"><div className="cc-sk-row"><b/><i/><i/></div><b className="cc-sk-tabs"/>
      {Array.from({length:7},(_,i)=><div className="cc-sk-row" key={i}><i/><div><b/><b/></div><b/></div>)}
    </section>
    <section className="cc-card"><div className="cc-sk-row"><i/><div><b/><b/></div><i/><i/></div>
      <div className="cc-sk-row"><i/><div><b/><b/></div><b/></div>
      <div className="cc-sk-row"><b/><b/><i/><i/><i/></div>
      <div className="cc-sk-row cc-sk-summary"><b/><b/><b/></div>
      <div className="cc-evidence">{[0,1].map(n=><div key={n}><b/>{[0,1,2].map(i=><div className="cc-sk-row" key={i}><i/><div><b/><b/></div><b/></div>)}</div>)}</div>
    </section></div>
}
