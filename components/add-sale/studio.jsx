import { mountField, fieldStyles } from "./invite-fields";
import { Popover, PopoverMenuItem, PopoverDivider } from "@/components/ui/Popover";
import { useState, useRef, useLayoutEffect } from "react";
import { Button } from "@/components/arc/button/button";
import { PencilSimple, ArrowCounterClockwise, Eye, EnvelopeSimple, CaretDown, CaretLeft, CaretRight } from "@phosphor-icons/react";
import { useEdgeFadeMask } from "@/lib/agent/use-edge-fade";
import { LOOKS, LOOKS_BY_KEY } from "@/lib/email/email-theme-studio";
import { Modal, FieldBox, ico } from "./preview";
import { errorsFor, validateEmail, trim } from "./file-model";
import { saveShared } from "./gateway";
import { mailRender, editable, author, addressKey, templateFor, senderOf } from "./post";
function Proof({ letter, chain, editor }) {
  const ref = useRef(null);
  const latest = useRef(editor);
  useLayoutEffect(() => { latest.current = editor; });
  useLayoutEffect(() => {
    const frame = ref.current;
    let watch;
    const ready = () => {
      const doc = frame.contentDocument;
      if (!doc?.body) return;
      doc.querySelectorAll("a").forEach((a) => a.removeAttribute("href"));
      // The renderer supplies the layout. Only replace known copy slots, never
      // the greeting, destination URL, or the generated transaction details.
      const editing = latest.current;
      if (editing) {
        const nodes = [];
        const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) nodes.push(walk.currentNode);
        for (const [field, label] of editing.fields.slice(1)) {
          const node = nodes.find(n => n.textContent.includes("TSP_SLOT_" + field));
          if (!node) { editing.fallback(true); return; }
          const input = doc.createElement("span");
          input.className = "invite-field";
          input.setAttribute("aria-label", label);
          input.dataset.placeholder = placeholder[field] || label;
          node.replaceWith(input);
          mountField(input,field,editing.content[field],text=>latest.current?.edit(field,text),
            insert=>latest.current?.activate(insert));
          input.onkeydown = event => {
            if (event.key === "Escape") latest.current?.cancel();
          };
        }
      }
      const fit = () => {
        frame.style.height = Math.ceil(doc.body.getBoundingClientRect().height + 3) + "px";
      };
      watch?.disconnect();
      watch = new ResizeObserver(fit);
      watch.observe(doc.body);
      fit();
    };
    frame.onload = ready;
    frame.srcdoc =
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:">` +
      letter.html.replaceAll("https://portal.thesalesprogressor.co.uk/emails/", "/emails/") +
      "<style>html{overflow:hidden}body{margin:0 auto!important;overflow-wrap:anywhere;display:flow-root}a{text-decoration:none;pointer-events:none}img{max-width:100%}textarea:focus{outline:2px solid #3485db;outline-offset:2px}textarea::placeholder{color:inherit;opacity:.75}" +
      (chain
        ? 'table[width="600"]{width:100%!important}table>tbody>tr>td{overflow-wrap:anywhere}body>table>tbody>tr>td{padding:0!important}'
        : "body{padding:0!important}body>p{margin:0!important;padding:10px 18px}body>div{max-width:100%;box-sizing:border-box}") +
      fieldStyles + "</style>";
    return () => {
      watch?.disconnect();
      frame.onload = null;
    };
  }, [letter.html]);
  return (
    <div className="p41-proof">
      <iframe ref={ref} sandbox="allow-same-origin" tabIndex={editor ? 0 : -1} style={{pointerEvents:editor?"auto":"none"}} title="Email preview" scrolling="no" />
    </div>
  );
}
const placeholder = {
  subject: "Use the automatic subject",
  intro: "Optional opening line",
  closing: "Optional closing line",
};
const portalFields = [
  ["subject", "Subject"],
  ["headline", "Heading"],
  ["body", "Message"],
  ["cta", "Button text"],
  ["note", "Privacy note (optional)"],
];
const autoFields = [
  ["subject", "Subject"],
  ["intro", "Opening"],
  ["closing", "Closing"],
];
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fieldValue = (e, change) => change(e.target.value.slice(0, 1600));
function CopyEditor({ kind, value, update }) {
  const portal = kind === "portal";
  return (
    <div className="p41-copy">
      <p>
        {portal
          ? "Use {address} for the property and {saleWord} for “purchase” or “sale”. The greeting and private link are added for you."
          : "We add the latest details between your opening and closing lines when the email is due."}
      </p>
      {(portal ? portalFields : autoFields).map(([key, label]) => (
        <label key={key}>
          <span>{label}</span>
          {key === "body" || key === "note" || key === "intro" || key === "closing" ? (
            <textarea
              rows={key === "body" ? 5 : 3}
              placeholder={placeholder[key]}
              value={value[key]}
              onChange={(e) => fieldValue(e, (x) => update(key, x))}
            />
          ) : (
            <input
              type="text"
              autoComplete="off"
              maxLength={180}
              value={value[key]}
              placeholder={placeholder[key]}
              onChange={(e) => update(key, e.target.value)}
            />
          )}
        </label>
      ))}
    </div>
  );
}
function StyleEditor({ design, change }) {
  const {ref, onScroll, mask} = useEdgeFadeMask();
  const shift = dir => ref.current?.scrollBy({left:dir*ref.current.clientWidth*.75,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  const selected = design.look || "coral",
    colour = design.accent || LOOKS_BY_KEY[selected]?.theme.accentColor || "#ff6b4a";
  useLayoutEffect(() => {
    const strip = ref.current;
    const item = strip?.querySelector('[aria-pressed="true"]');
    if (!item) return;
    const dx = item.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (dx < 16 || dx + item.offsetWidth > strip.clientWidth - 16)
      strip.scrollLeft += dx - (strip.clientWidth - item.offsetWidth) / 2;
  }, [selected, ref]);
  const order = ["coral", "elegant", "midnight", "minimal", "sage", "navygold", "editorial", "grape", "paper"];
  const looks = [...order.map((k) => LOOKS_BY_KEY[k]), ...LOOKS.filter((x) => !order.includes(x.key))];
  return (
    <div className="p41-palette">
      <div className="studio-strip">
      <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="Previous designs" onClick={()=>shift(-1)}>{ico(CaretLeft,16)}</button>
      <div ref={ref} onScroll={onScroll} style={{maskImage:mask,WebkitMaskImage:mask}} className="p41-looks" aria-label="Email designs">
        {looks.map(({ key, label, theme }) => (
          <button
            type="button"
            key={key}
            aria-pressed={selected === key}
            onClick={() => change({ look: key, accent: void 0, shape: void 0 })}
          >
            <i style={{ background: theme.cardBg || "#fff", color: theme.headerColor }}>
              <span style={{ background: theme.headerColor }} />
              <b style={{ background: theme.accentColor }} />
            </i>
            {label}
          </button>
        ))}
      </div>
      <button className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" aria-label="More designs" onClick={()=>shift(1)}>{ico(CaretRight,16)}</button>
      </div>
      <div className="p41-picker">
        <label style={{ "--hue": colour }}>
          Accent{" "}
          <input
            type="color"
            aria-label="Accent colour"
            value={colour}
            onChange={(e) => change({ accent: e.target.value })}
          />
        </label>
        <label>
          Button{" "}
          <span className="role-option">
            <select
              aria-label="Button shape"
              value={design.shape || LOOKS_BY_KEY[selected].theme.buttonShape || "rounded"}
              onChange={(e) => change({ shape: e.target.value })}
            >
              {["rounded", "pill", "square"].map((x) => (
                <option key={x} value={x}>
                  {x[0].toUpperCase() + x.slice(1)}
                </option>
              ))}
            </select>
            {ico(CaretDown, 14)}
          </span>
        </label>
      </div>
    </div>
  );
}
export function Letter({ item, close, c }) {
  const { kind, k, id } = item,
    portal = kind === "portal",
    request = kind === "intro" || kind === "chain" || portal;
  const current = c.mail.design || {},
    key = addressKey(item),
    override = portal ? c.mail.copies?.[key] : null;
  const shared = author(c) && editable(kind) && !c.live && !c.readOnly;
  const individual = portal && !c.live && !c.readOnly;
  const repair = request && !c.live && !c.readOnly && !["Opted out", "Already invited"].includes(item.reason);
  const [tab, select] = useState(item.example?.tab || (item.email ? "view" : "address")),
    [address, A] = useState(item.email || "");
  const [fallback, setFallback] = useState(false);
  const dialog = useRef(null);
  const [previewing, preview] = useState(false);
  const [brand, B] = useState(current),
    [copy, W] = useState(override || templateFor(kind, current)),
    [scope, S] = useState(item.example?.shared ? "shared" : individual ? "single" : "shared");
  const [err, E] = useState(""),
    [busy, wait] = useState(false),
    [ask, confirm] = useState(item.example?.discard ? "close" : null);
  const body = useRef(null);
  const subject = useRef(null);
  const insertToken = useRef(null);
  const [saved, notify] = useState("");
  useLayoutEffect(()=>{
    if (!saved) return;
    const timer = setTimeout(()=>notify(""),3000);
    return ()=>clearTimeout(timer);
  },[saved]);
  const single = scope === "single",
    style = tab === "style",
    writing = tab === "words",
    editing = style || writing || tab === "address";
  const content = writing && !single ? templateFor(kind, brand) : copy;
  const dirty =
    !editing ? false : tab === "address"
      ? address !== (item.email || "")
      : writing && single
        ? !equal(copy, override || templateFor(kind, current))
        : !equal(brand, current);
  const active = writing ? (single ? copy : null) : override;
  const proof = mailRender(c, item, editing ? brand : current, active);
  const fields = portal ? portalFields : autoFields;
  const inline = writing && !previewing && !fallback;
  const slots = Object.fromEntries(fields.map(([name]) => [name, "TSP_SLOT_" + name]));
  const layout = inline ? mailRender(c, item, {...brand, [kind]:slots}, slots) : proof;
  const move = (dest) => {
    setFallback(false);
    preview(false);
    E("");
    confirm(null);
    B(current);
    W(override || templateFor(kind, current));
    A(item.email || "");
    if (dest === "close") {
      close();
      return;
    }
    if (["single", "shared"].includes(dest)) {
      S(dest);
      dest = "words";
    }
    select(dest);
    requestAnimationFrame(() => {
      body.current?.scrollTo(0, 0);
      if (dest === "address") body.current?.querySelector("input")?.focus();
    });
  };
  const go = (dest) => {
    if (busy) return;
    notify("");
    if (dirty) {
      confirm(dest);
      return;
    }
    move(dest);
  };
  const edit = (field, x) => {
    E("");
    if (single) W({ ...copy, [field]: x });
    else B({ ...brand, [kind]: { ...content, [field]: x } });
  };
  const latestEdit = useRef(edit);
  useLayoutEffect(()=>{ latestEdit.current = edit; });
  useLayoutEffect(()=>{
    if (!inline || !subject.current || ask) return;
    insertToken.current = null;
    mountField(subject.current,"subject",content.subject,text=>latestEdit.current("subject",text),
      insert=>{insertToken.current=insert;});
  },[inline, ask, scope]);
  function insert(key) {
    if (!insertToken.current) subject.current?.focus();
    insertToken.current?.(key);
  }
  const save = async () => {
    if (busy || !dirty) return;
    E("");
    wait(true);
    try {
      if (tab === "address" && repair) {
        const email = trim(address);
        if (!validateEmail(email)) throw Error("Enter a valid email address.");
        if (k) {
          const issue = errorsFor({ ...c.d, [k + "Email"]: email }, k).email;
          if (issue) throw Error(issue);
        }
        const data = k
          ? { [k + "Email"]: email, [k + "Invite"]: false, checks: c.d.checks?.filter((t) => t !== k + "Email") }
          : { links: c.d.links.map((n) => (n.uid === id ? { ...n, email, invite: false } : n)) };
        await c.storeMail(c.mail, data, "Email address saved");
      } else {
        if (writing && fields.some(([name])=> (content[name] || "").length > (["subject","headline","cta"].includes(name)?180:1600)))
          throw Error("Shorten the text before saving. Headings, subjects and buttons allow 180 characters. Other fields allow 1,600.");
        if (writing && portal && ["subject", "headline", "body", "cta"].some((f) => !trim(content[f])))
          throw Error("Enter a subject, heading, message and button text.");
        if (
          writing &&
          Object.values(content).some((t) =>
            /[{}]/.test(String(t).replace(portal ? /\{(saleWord|address)\}/g : /^$/g, "")),
          )
        )
          throw Error("Check the fields in braces before saving.");
        if (writing && single && individual) {
          const copies = { ...c.mail.copies },
            reset = equal(copy, templateFor(kind, current));
          if (reset) delete copies[key];
          else copies[key] = copy;
          await c.storeMail({ ...c.mail, copies }, {}, reset ? "Template restored" : "Email saved");
        } else if (shared) {
          if (!c.config.canonical) await saveShared(c, brand, kind, style);
          c.setMail({ ...c.mail, design: brand });
          c.tell(style ? "Email design saved" : "Template saved");
        } else throw Error("You don’t have permission to save this change.");
      }
      wait(false);
      notify(tab === "address" ? "Address saved" : style ? "Design saved" : single ? "Email saved" : "Template saved");
      move("view");
    } catch (e) {
      E(e.message || "We couldn’t save. Please try again.");
      wait(false);
    }
  };
  const owner = c.entry === "client" ? "your progression business" : senderOf(c);
  const plain = tab === "view";
  const scopeHint = style
    ? "Shared by " + owner + " across branded client emails."
    : writing
      ? single
        ? "Only for " + item.who + " at " + c.d.street + "."
        : "All future " + item.type.toLowerCase() + " emails for " + owner + "."
      : "";
  const title = ask
    ? "Discard changes?"
    : style
      ? "Email design"
      : writing
        ? single
          ? "Edit this email"
          : "Edit template"
        : item.type;
  return (
    <Modal status={saved} portalRef={dialog} title={title} close={() => (ask ? confirm(null) : go("close"))} wide>
      {ask ? (
        <div className="p4-pair">
          <Button variant="ghost" onClick={() => confirm(null)}>
            Keep editing
          </Button>
          <Button variant="danger" onClick={() => move(ask)}>
            Discard
          </Button>
        </div>
      ) : (
        <>
          <div className="p41-email" ref={body} key={tab === "address" ? "view" : tab}>
            {(plain || tab === "address") && (
                  <div className="p41-headline">
                    <div>
                      <span>From</span>
                      <b>{proof.from}</b>
                    </div>
                    <div>
                      <span>To</span>
                      <b>
                        {item.who}
                        {plain && <small>{item.email}</small>}
                      </b>
                      {repair && plain && (
                        <button aria-label="Edit recipient email" className="agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh sale-icon" onClick={() => go("address")}>
                          {ico(PencilSimple, 17)}
                        </button>
                      )}
                    </div>
                    {tab === "address" && (
                      <section className="p41-address">
                        <FieldBox name="amendEmail" label="Email address" kind="email" value={address}
                          on={(x) => { A(x); E(""); }} />
                        <p>{item.fixed ? "The progressor’s introduction settings apply." : "Changing the address switches this invitation off until you select it again."}</p>
                      </section>
                    )}
                    {!request && <p>The details will reflect the sale when the update is due.</p>}
                    {override && <p>Edited for {item.who} only.</p>}
                    {kind === "intro" && (
                      <p>
                        {item.link
                          ? "The introduction includes a private portal link."
                          : "No portal link is available for this introduction."}
                      </p>
                    )}
                    {editable(kind) && !shared && !c.live && (
                      <p>
                        {c.out
                          ? "The progressor manages these emails."
                          : c.entry === "client"
                            ? "Your business owner manages the design."
                            : "Your director manages the design."}
                      </p>
                    )}
                  </div>
                )}
                {editing && <p className="p41-scope">{scopeHint}</p>}
                {style && (
                  <StyleEditor
                    design={brand}
                    change={(part) => {
                      B({ ...brand, ...part });
                      E("");
                    }}
                  />
                )}
                {writing && single && override && (
                  <div className="p41-tools">
                    <button
                      disabled={equal(copy, templateFor(kind, current))}
                      onClick={() => {
                        W(templateFor(kind, current));
                        preview(true);
                        E("");
                      }}
                    >
                      {ico(ArrowCounterClockwise, 16)}Use template
                    </button>
                  </div>
                )}
            {writing && !previewing && (
              fallback ? <CopyEditor kind={kind} value={content} update={edit} /> : <>
                <style>{fieldStyles}</style>
                <div className="invite-subject">
                  <span>Subject</span>
                  <div ref={subject} className="invite-field" data-placeholder="Automatic subject" aria-label="Subject" />
                </div>
                {portal ? <div className="merge-tools" role="group" aria-label="Insert personalisation">
                  <span>Insert</span>
                  <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>insert("address")}>Property address</button>
                  <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>insert("saleWord")}>Sale / purchase</button>
                </div> : <p className="studio-hint">Edit the opening and closing lines. Sale details update automatically.</p>}
              </>
            )}
            {!inline && <div className="p41-subject">{proof.subject}</div>}
            <Proof key={inline ? "editing" : "preview"} letter={layout} chain={kind === "chain"}
              editor={inline ? {fields,content,edit,activate:fn=>{insertToken.current=fn;},fallback:setFallback,cancel:()=>go("view")} : null} />
          </div>
          {err && (
            <p role="alert" className="p4-danger">
              {err}
            </p>
          )}
          <div className="p41-letter-actions">
            {writing && <Button variant="ghost" disabled={busy} onClick={()=>preview(!previewing)}>
              {previewing ? "Edit" : "Preview"}
            </Button>}
            {editing ? (
              <>
                <Button variant="ghost" disabled={busy} onClick={() => go(item.email ? "view" : "close")}>
                  Cancel
                </Button>
                <Button disabled={!dirty || busy} onClick={save}>
                  {busy
                    ? "Saving…"
                    : style
                      ? "Save design"
                      : writing && !single
                        ? "Save template"
                        : tab === "address"
                          ? "Save address"
                          : "Save email"}
                </Button>
              </>
            ) : (
              <>
                {individual || shared ? (
                  <Popover portalRef={dialog} placement="top-start" width={244} neutral
                    focusFirstOnKeyboardOpen restoreTriggerFocus menuArrowNavigation observeSize
                    trigger={open => <Button variant="secondary" aria-expanded={open} aria-haspopup="menu">
                      {ico(PencilSimple,17)} Customise {ico(CaretDown,14)}
                    </Button>}>
                    {dismiss => <>
                      {individual && <PopoverMenuItem icon={ico(PencilSimple,18)} description={item.who + " only"}
                        onClick={()=>{dismiss();go("single");}}>Edit this email</PopoverMenuItem>}
                      {individual && shared && <PopoverDivider/>}
                      {shared && <PopoverMenuItem icon={ico(EnvelopeSimple,18)} description="Future emails of this type"
                        onClick={()=>{dismiss();go("shared");}}>Edit shared template</PopoverMenuItem>}
                      {shared && <PopoverMenuItem icon={ico(Eye,18)} description="All branded client emails"
                        onClick={()=>{dismiss();go("style");}}>Email design</PopoverMenuItem>}
                    </>}
                  </Popover>
                ) : <span/>}
                <Button onClick={close}>Done</Button>
              </>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
