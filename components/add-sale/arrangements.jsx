import { useState, useEffect, useRef } from "react";
import { ContactAvatar } from "@/components/ui/Avatar";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import Segmented from "@/components/arc/segmented-control/segmented-control";
import { Button } from "@/components/arc/button/button";
import {
  CaretRight,
  CaretDown,
  Plus,
  Buildings,
  FileText,
  NotePencil,
  Paperclip,
  Camera,
  Trash,
  WarningCircle,
  Users,
  HandCoins,
  ArrowsOutSimple,
  Briefcase,
} from "@phosphor-icons/react";
import { ico, useFile, FieldBox, Fold, Modal, activeMotion, Tick } from "./preview";
import { responsibility, gbp, rateDescription, statement, rateNeeds, payment } from "./business";
import { BranchPreview, ChainStudio } from "./chain";
export function Digit({ value }) {
  return value == null ? (
    <span>—</span>
  ) : !activeMotion() ? (
    <span>{gbp(value)}</span>
  ) : (
    <AnimatedNumber value={value} duration={450} format={gbp} />
  );
}
function Badge({ name, role = "agent", size = 36 }) {
  return name && name !== "Decide later" ? (
    <ContactAvatar identityRole={role} size={size} art={false} contact={{ name, roleType: role }} />
  ) : (
    <span className="person-spare">{ico(Users, 18)}</span>
  );
}
function PickPerson({ label, list, selected, me, role = "agent", set }) {
  const [visible, V] = useState(false);
  return (
    <div className="picker-person">
      <button className="a-split" aria-expanded={visible} onClick={() => V(!visible)}>
        <span key={selected} className="face-in">
          <Badge role={role} name={selected} />
        </span>
        <span className="a-name">
          <small>{label}</small>
          <strong>
            {selected}
            {me === selected ? " (you)" : ""}
          </strong>
        </span>
        {ico(CaretDown, 17)}
      </button>
      <Fold open={visible}>
        <div className="selection">
          {list.map(({ id, name: n }) => (
            <button
              type="button"
              className="a-split"
              aria-pressed={n === selected}
              onClick={() => {
                set(id);
                V(false);
              }}
              key={id}
            >
              <Badge name={n} size={30} role={role} />
              <span>
                {n}
                {me === n ? " (you)" : ""}
              </span>
              {selected === n && <Tick />}
            </button>
          ))}
        </div>
      </Fold>
    </div>
  );
}
export function AgencyChoice({ selected, on, clients }) {
  return (
    <div className="firm-list">
      {clients.map((a) => (
        <button className="a-split" key={a.id} aria-pressed={selected.id === a.id} onClick={() => on(a)}>
          <span className="person-spare">{ico(Buildings, 20)}</span>
          <span className="a-name">
            <strong>{a.agency}</strong>
            <small>
              {a.rate?.type === "flat"
                ? gbp(a.rate.pence) + " per sale"
                : a.rate?.type === "tiered"
                  ? "Price bands"
                  : rateDescription(a, {})}
            </small>
          </span>
          {a.id === selected.id && <Tick />}
        </button>
      ))}
    </div>
  );
}
function Assignment() {
  const c2 = useFile();
  const { agency, entry, profile, d, patch, out, setOut, changeClient } = c2;
  const { client, internal, display, name, me, assigned, provider } = responsibility(c2);
  const { charge, issue } = statement(c2);
  const [choosing, choose] = useState(false),
    [pending, ask] = useState(c2.config.canonical && c2.book.loading?.example?.swap ? c2.config.clients[1] : null);
  const swap = (a) => {
    choose(false);
    if (a.id === agency.id) return;
    if (d.links?.some((n) => n.kind === "file")) ask(a);
    else changeClient(a);
  };
  const { agents, team, firms } = c2.config;
  const view = !client && firms.length > 0;
  const counterpart = client
    ? agency.agency
    : out
      ? "External progression"
      : internal
        ? "Agreed by " + (agents.find((v) => v.id === d.owner)?.name || me)
        : "Progressing the sale";
  const role = client || internal ? "progressor" : "agent";
  return (
    <section id="team" className="a-card" data-panel="team">
      <SectionButton
        id="team"
        icon={out ? <span className="person-spare">{ico(Buildings, 18)}</span> : <Badge name={name} role={role} />}
        main={out && !provider ? "Choose a progressor" : display}
        label={counterpart}
        accessory={issue && <span className="a-warn">{ico(WarningCircle, 19)}</span>}
      />
      <Fold open={c2.panel === "team"}>
        <div className="a-panel">
          {view && (
            <div className="a-choose">
              <Segmented
                label="Progression"
                fullWidth
                value={out ? "out" : "self"}
                options={[
                  { value: "self", label: "Our agency" },
                  { value: "out", label: "Outsource" },
                ]}
                onValueChange={(v) => setOut(v === "out")}
              />
            </div>
          )}
          {client && (
            <button className="a-split" onClick={() => choose(true)}>
              <span className="person-spare">{ico(Buildings, 19)}</span>
              <span className="a-name">
                <small>Client agency</small>
                <strong>{agency.agency}</strong>
              </span>
              {ico(CaretRight, 16)}
            </button>
          )}
          {choosing && (
            <Modal title="Client agency" close={() => choose(false)}>
              <AgencyChoice clients={c2.config.clients} selected={agency} on={swap} />
            </Modal>
          )}
          {pending && (
            <Modal
              title="Change client agency?"
              sub={
                "The existing file links belong to " +
                agency.agency +
                ". Switching to " +
                pending.agency +
                " will remove those links. Other properties and details will stay here."
              }
              close={() => ask(null)}
            >
              <div className="ch-actions">
                <button className="textact" onClick={() => ask(null)}>
                  Cancel
                </button>
                <Button
                  type="button"
                  onClick={() => {
                    patch({ links: d.links.filter((n) => n.kind !== "file"), ends: {} });
                    changeClient(pending);
                    ask(null);
                  }}
                >
                  Change agency
                </Button>
              </div>
            </Modal>
          )}
          {out ? (
            <div className="firm-list">
              {firms.map((p) => {
                const missing = rateNeeds(p.rate, d),
                  fee = statement({ ...c2, d: { ...d, provider: p.id } });
                return (
                  <button
                    key={p.id}
                    className="a-split"
                    aria-pressed={d.provider === p.id}
                    onClick={() => patch({ provider: p.id })}
                  >
                    <span className="person-spare">{ico(Briefcase, 18)}</span>
                    <span className="a-name">
                      <strong>{p.agency}</strong>
                      <small>{missing || gbp(fee.charge) + " · " + rateDescription(p.rate, d)}</small>
                    </span>
                    {d.provider === p.id && <Tick />}
                  </button>
                );
              })}
              <p className="aside-copy">
                To hand this over, add a way to reach each side and a named case handler at both firms.
              </p>
            </div>
          ) : internal ? (
            <>
              {c2.config.isDirector && (
                <PickPerson
                  label="Who agreed this sale?"
                  list={agents}
                  me={me}
                  selected={agents.find((v) => v.id === d.owner)?.name || me}
                  set={(owner) => patch({ owner })}
                />
              )}
              <PickPerson
                label="Who’s progressing it?"
                list={[{ id: "", name: "Decide later" }, ...team]}
                selected={team.find((v) => v.id === d.lead)?.name || "Decide later"}
                role="progressor"
                me={me}
                set={(lead) => patch({ lead: lead === "Decide later" ? "" : lead })}
              />
              {!d.lead && <p className="aside-copy">You can assign a progressor later from the file.</p>}
            </>
          ) : client && profile !== "single" ? (
            <PickPerson
              role="progressor"
              label="Progressing for the client"
              list={team}
              me={me}
              selected={assigned}
              set={(clientLead) => patch({ clientLead })}
            />
          ) : ["director", "founder"].includes(profile) ? (
            <PickPerson
              label="File owner"
              list={agents}
              me={me}
              selected={assigned}
              set={(owner) => patch({ owner })}
            />
          ) : (
            <p className="aside-copy">
              {client
                ? "You’re progressing this sale for " +
                  agency.agency +
                  ". You’re the only progressor in this business."
                : profile === "negotiator"
                  ? "The file will be assigned to you. A director can change the file owner."
                  : "You’ll look after the sale and receive reminders in your Hub."}
            </p>
          )}
        </div>
      </Fold>
      {(client || out) && issue && (
        <p className="fee-issue" role="status">
          {issue === "Fee not set"
            ? client
              ? profile !== "member"
                ? "Set a fee for " +
                  agency.agency +
                  " in Clients before creating this sale, or choose a different agency."
                : "Ask your business owner to set the client fee before you create the sale."
              : "Ask " + provider.agency + " to set your rate, or choose another progressor."
            : issue === "Choose a progressor"
              ? "Select the business you’d like to handle this sale."
              : issue + " to see the progression fee."}
        </p>
      )}
    </section>
  );
}
function SectionButton({ id, icon, label, main, accessory = null }) {
  const { panel, toggle } = useFile();
  return (
    <button type="button" onClick={() => toggle(id)} className="a-split a-section" aria-expanded={panel === id}>
      {icon}
      <span className="a-name">
        <strong>{main}</strong>
        <small>{label}</small>
      </span>
      {accessory}
      {ico(CaretDown, 17)}
    </button>
  );
}
export function StartTeam() {
  return (
    <>
      <Assignment />
      <BranchPreview />
    </>
  );
}
function Line({ name, value, hint = null, negative = false }) {
  return (
    <div className="fee-row">
      <span>
        {name}
        {hint && <small>{hint}</small>}
      </span>
      <strong>
        {typeof value === "number" ? (
          <>
            {negative && value > 0 ? "−" : ""}
            <Digit value={value} />
          </>
        ) : (
          (value ?? "—")
        )}
      </strong>
    </div>
  );
}
function Fees() {
  const c2 = useFile();
  const { d, patch, edit, panel, out, allowance, agency, jump, drafts } = c2;
  const {
    client,
    price,
    provider,
    issue,
    charge,
    fixed,
    amount,
    invalid,
    raw,
    ex,
    gross,
    income,
    net,
    pending,
    refs,
  } = statement(c2);
  const [explain, explainSet] = useState(false);
  const rate = provider?.rate;
  const total = client ? charge : net;
  const commissionMessage = !amount
    ? "Add commission"
    : invalid
      ? "Check the amount"
      : raw == null
        ? "Add the agreed price"
        : pending
          ? "Check referrals"
          : issue;
  const costName = provider?.agency || "TSP";
  const headline = client ? "Progression fee" : "Fees and commission";
  const label = client
    ? panel === "fees"
      ? "Agreed with your client"
      : rateDescription(rate, d)
    : net != null
      ? "Agency total incl. VAT"
      : issue || commissionMessage;
  return (
    <section id="fees" className="a-card">
      <SectionButton
        id="fees"
        icon={<span className="person-spare">{ico(HandCoins, 21)}</span>}
        label={label}
        main={headline}
        accessory={
          total != null ? (
            <strong className="total-small">
              <Digit value={total} />
            </strong>
          ) : null
        }
      />
      <Fold open={panel === "fees"}>
        <div className="a-panel finance">
          <button className="fee-edit" onClick={() => edit("property", "price")}>
            <span>Agreed price</span>
            <span>
              {price ? <Digit value={price} /> : "Add price"}
              {ico(CaretRight, 15)}
            </span>
          </button>
          {!client && (
            <>
              <div className="fee-method">
                <div>
                  <span>Commission</span>
                  <Segmented
                    fullWidth
                    label="Commission"
                    value={fixed ? "fixed" : "percent"}
                    options={[
                      { label: "Percentage", value: "percent" },
                      { label: "Fixed", value: "fixed" },
                    ]}
                    onValueChange={(basis) => patch({ basis })}
                  />
                </div>
                <div>
                  <span>VAT</span>
                  <Segmented
                    fullWidth
                    label="VAT"
                    value={d.vat || "ex"}
                    options={[
                      { label: "Plus VAT", value: "ex" },
                      { label: "Included", value: "inc" },
                    ]}
                    onValueChange={(vat) => patch({ vat })}
                  />
                </div>
              </div>
              <FieldBox
                key={fixed ? "fixed" : "pct"}
                label={fixed ? "Commission (£)" : "Commission (%)"}
                decimal
                name="agentFee"
                value={amount}
                on={(value) =>
                  patch({ [fixed ? "fixedFee" : "pctFee"]: value.replace(/[,£% ]/g, "").slice(0, 13) })
                }
                msg={
                  invalid
                    ? fixed
                      ? "Enter a valid fee in pounds and pence."
                      : "Enter a percentage above 0 and up to 100."
                    : ""
                }
              />
              <div className="fee-ledger">
                <Line name="Commission before VAT" value={ex} />
                <Line name="VAT at 20%" value={gross == null ? null : gross - ex} />
                <Line name="Commission incl. VAT" value={gross} />
              </div>
              {refs.length > 0 && (
                <div className="ref-block">
                  <button className="fee-edit" aria-expanded={explain} onClick={() => explainSet(!explain)}>
                    <span>
                      {refs.length === 1 ? "Referral" : "Referrals"} · {refs.length}
                    </span>
                    <span>
                      {pending ? "Check amounts" : <Digit value={income} />}
                      {ico(CaretDown, 17)}
                    </span>
                  </button>
                  <Fold open={explain || pending}>
                    {refs.map(([k, name]) => (
                      <div key={k} className="fee-ref">
                        <span>
                          {name}
                          <small>{d[k].name}</small>
                        </span>
                        {drafts.current[k] ? (
                          <button className="textact" onClick={() => jump(k)}>
                            Finish edit
                          </button>
                        ) : (
                          <FieldBox
                            name={k + "Amount"}
                            decimal
                            label="Fee (£)"
                            value={d[k].fee}
                            on={(fee) => patch({ [k]: { ...d[k], fee: fee.replace(/[,£ ]/g, "").slice(0, 10) } })}
                            msg={d[k].fee && payment(d[k].fee) == null ? "Check fee" : ""}
                          />
                        )}
                      </div>
                    ))}
                  </Fold>
                </div>
              )}
            </>
          )}
          {client ? (
            <div className="fee-ledger">
              <Line name="Client" value={agency.agency} />
              {rate?.type === "tenure" ? (
                <>
                  <Line name="Freehold" value={gbp(rate.freeholdPence)} />
                  <Line name="Leasehold" value={gbp(rate.leaseholdPence)} />
                </>
              ) : rate?.type === "tiered" ? (
                rate.bands.map((b, i) => (
                  <Line
                    key={i}
                    name={b.uptoPence ? "Up to " + gbp(b.uptoPence) : "Over " + gbp(rate.bands[i - 1].uptoPence)}
                    value={gbp(b.pence)}
                  />
                ))
              ) : rate?.type === "percent" ? (
                <Line name="Agreed rate" value={rateDescription(rate, d)} />
              ) : null}
            </div>
          ) : (
            <Line
              name={out ? "Progression · " + costName : "TSP exchange fee"}
              negative
              value={issue || charge}
              hint={out && rate ? rateDescription(rate, d) : null}
            />
          )}
          {!client && !out && allowance && (
            <div className="first-ex">
              <Tick size={18} />
              <p>
                First exchange free
                <small>Applies to your agency’s first eligible exchange, whichever sale gets there first.</small>
              </p>
            </div>
          )}
          <div className="fee-bottom" aria-live="polite">
            <span>
              {client ? "Your progression fee" : "Agency total"}
              <small>
                {client ? rateDescription(rate, d) : net == null ? commissionMessage : "Includes VAT on commission"}
              </small>
            </span>
            <strong>
              <Digit value={total} />
            </strong>
          </div>
          {issue && (
            <button
              className="textact"
              onClick={() =>
                jump(issue === "Add the agreed price" ? "price" : issue === "Choose tenure" ? "tenure" : "team")
              }
            >
              {issue === "Fee not set" ? "Check progression arrangements" : issue}
              {ico(CaretRight, 15)}
            </button>
          )}
        </div>
      </Fold>
    </section>
  );
}
function Extras() {
  const c = useFile();
  const { d, patch, panel, selectPicture, edit } = useFile();
  const files = d.papers || [],
    picker = useRef(null),
    [message, say] = useState(""),
    [preview, see] = useState(c.config.canonical && c.book.loading?.example?.paper ? files[0] : null);
  const photo = preview?.type?.startsWith("image/");
  const [url, U] = useState("");
  useEffect(() => {
    if (!preview) return;
    if (preview.path) {
      let live=true;
      c.book.read(preview.path).then(url=>{if(live) U(url);}).catch(()=>{if(live){ see(null); say("Couldn’t open this document. Try again."); }});
      return ()=>{live=false;};
    }
    const u = URL.createObjectURL(preview);
    U(u);
    return () => URL.revokeObjectURL(u);
  }, [preview]);
  const add = (e) => {
    const next = files.slice();
    let err = "";
    for (let file of Array.from(e.target.files)) {
      if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size) {
        err = "Choose a PDF, JPG, PNG or WebP file.";
        continue;
      }
      if (file.size > 20 * 1024 * 1024) {
        err = "Choose files up to 20 MB each.";
        continue;
      }
      if (next.some((f) => f.name === file.name && f.size === file.size)) {
        err = "That document is already here.";
        continue;
      }
      next.push(file);
    }
    e.target.value = "";
    say(err);
    patch({ papers: next, undoPaper: null });
  };
  const info = [
    d.note?.trim() ? "Internal note" : "",
    files.length ? files.length + (files.length === 1 ? " document" : " documents") : "",
  ].filter(Boolean);
  return (
    <section id="extra" className="a-card">
      <SectionButton
        id="extra"
        label={info.join(" · ") || "Notes, documents and photos"}
        main="Additional details"
        icon={<span className="person-spare">{ico(FolderIcon, 21)}</span>}
      />
      <Fold open={panel === "extra"}>
        <div className="a-panel">
          <label className="private-note">
            <span>{ico(NotePencil, 19)}Internal note</span>
            <textarea
              placeholder="What should your team know?"
              value={d.note || ""}
              rows={3}
              onChange={(e) => patch({ note: e.target.value })}
            />
          </label>
          {d.file && (
            <button className="a-split" onClick={() => edit("original", "")}>
              <span className="person-spare">{ico(FileText, 20)}</span>
              <span className="a-name">
                <strong>{d.file}</strong>
                <small>Original memorandum</small>
              </span>
              {ico(ArrowsOutSimple, 18)}
            </button>
          )}
          {files.map((f, i) => (
            <div className="paper-record" key={i}>
              <button className="a-split" onClick={() => see(f)}>
                <span className="person-spare">{ico(Paperclip, 19)}</span>
                <span className="a-name">
                  <strong>{f.name}</strong>
                  <small>{Math.ceil(f.size / 1024).toLocaleString("en-GB")} KB</small>
                </span>
              </button>
              <button
                aria-label={"Remove " + f.name}
                className="round quiet"
                onClick={() => {
                  say("");
                  patch({ papers: files.filter((x) => x !== f), undoPaper: f });
                }}
              >
                {ico(Trash, 17)}
              </button>
            </div>
          ))}
          {d.undoPaper && (
            <div className="undo">
              <span>Document removed</span>
              <button
                className="textact"
                onClick={() => patch({ papers: files.concat(d.undoPaper), undoPaper: null })}
              >
                Undo
              </button>
            </div>
          )}
          <input ref={picker} type="file" onChange={add} hidden multiple accept=".png,.webp,.jpg,.jpeg,.pdf" />
          {message && (
            <p className="bad" role="alert">
              {message}
            </p>
          )}
          <button className="a-split" onClick={() => picker.current.click()}>
            {ico(Plus, 18)}
            <span>Add supporting documents</span>
          </button>
          <button className="a-split" onClick={selectPicture}>
            {ico(Camera, 19)}
            <span>{d.photo ? "Change" : "Add"} property photo</span>
          </button>
        </div>
      </Fold>
      {preview && (
        <Modal
          title={preview.name}
          close={() => {
            see(null);
            U("");
          }}
          wide
        >
          {url &&
            (photo ? (
              <img className="local-image" src={url} alt={preview.name} />
            ) : (
              <div className="file-open">
                <p>PDF · {Math.ceil(preview.size / 1024)} KB</p>
                <a href={url} target="_blank" rel="noreferrer noopener">
                  View document
                </a>
              </div>
            ))}
        </Modal>
      )}
    </section>
  );
}
import { FolderSimple as FolderIcon } from "@phosphor-icons/react";
export function ExtrasPanel() {
  const { studio, openStudio } = useFile();
  return (
    <>
      <div className="file-tools">
        <Fees />
        <Extras />
      </div>
      {studio && <ChainStudio start={studio} close={() => openStudio("")} />}
    </>
  );
}
