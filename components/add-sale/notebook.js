import { restoreDraftAgencies } from "@/lib/sale-intake/drafts";
import { useState, useEffect, useRef } from "react";
import { request, preparePeople, uploadFile } from "./gateway";
import { discardDraftAction } from "@/app/actions/transactions";

const clean = (data) =>
  JSON.parse(
    JSON.stringify(data, (k, v) =>
      ["pages", "photo", "photoBlob", "_removed"].includes(k) || v instanceof Blob ? undefined : v,
    ),
  );
function legacy(r, agencyId) {
  const d = {
    street: r.propertyAddress,
    price: r.purchasePrice ? String(r.purchasePrice / 100) : "",
    tenure: r.tenure ? (r.tenure === "leasehold" ? "Leasehold" : "Freehold") : "",
    basis: r.agentFeePercent != null ? "percent" : "fixed",
    pctFee: r.agentFeePercent?.toString(),
    fixedFee: r.agentFeeAmount != null ? String(r.agentFeeAmount / 100) : "",
    note: r.notes || "",
    vat: r.agentFeeIsVatInclusive ? "inc" : "plus",
    onward: !!r.onwardBroker,
    links: r.chainStubs.map((s) => ({
      uid: s.id,
      kind: "external",
      street: s.stubPropertyAddress,
      side: s.direction === "above" ? "up" : "down",
      firm: s.stubAgencyName,
      agent: s.stubAgentName,
      phone: s.stubAgentPhone,
      email: s.stubAgentEmail,
      note: s.stubNotes,
      invite: false,
    })),
  };
  for (const [side, rows] of [
    ["seller", r.vendors],
    ["buyer", r.purchasers],
  ])
    rows.forEach((p, i) => {
      const k = side + (i ? i + 1 : "");
      d[k] = p.companyName || p.name;
      d[k + "Phone"] = p.phone || "";
      d[k + "Email"] = p.email || "";
      if (p.companyName) {
        d[k + "Rep"] = p.name;
        d[k + "Company"] = true;
      }
    });
  for (const [key, p, fee] of [
    ["buyerLaw", r.purchaserSolicitor, r.referralFee],
    ["sellerLaw", r.vendorSolicitor, r.referralFee],
    ["buyerBroker", r.broker, r.brokerReferralFee],
    ["sellerBroker", r.onwardBroker, r.onwardBrokerReferralFee],
  ]) {
    if (p)
      d[key] = {
        ...p,
        name: p.firmName,
        handler: p.contactName,
        matched: !!p.contactId,
        referred: key.endsWith("Law") ? r.referredFirmId === p.firmId : fee != null,
        fee: fee != null ? String(fee / 100) : "",
      };
  }
  return {
    id: "legacy-" + r.id,
    agencyId,
    at: Date.parse(r.createdAt),
    entry: "new",
    d,
    s: { ...d },
    legacyMemo: r.mosStoragePath ? r.mosFilename || "Memo.pdf" : null,
    out: r.progressedBy === "progressor",
    fund:
      { mortgage: "Mortgage", cash_buyer: "Cash", cash_from_proceeds: "Cash from a sale" }[r.purchaseType] || "",
  };
}
const memory = (r) => ({
  id: r?.id || crypto.randomUUID(),
  revision: r?.revision || 0,
  reviewY: r?.reviewY || 0,
  sections: r?.sections || {},
  pending: Promise.resolve(),
  uploads: new WeakMap(),
});

export function useNotebook({ config, agency, entry, reopen, announce }) {
  const [rows, list] = useState([]),
    [fault, error] = useState(false),
    [status, say] = useState("idle");
  const [overlay, screen] = useState(false),
    [loading, start] = useState(null),
    [id, key] = useState(() => crypto.randomUUID());
  const ref = useRef(null);
  const m = ref.current ?? (ref.current = { ...memory(), id });
  const readonly = config.canonical;
  const api = readonly ? config.request : request;
  const refresh = () =>
    api("list")
      .then(({ rows }) => {
        const extras = config.initialDrafts
          .map((r) => legacy(r, config.agencyId))
          .filter((r) => !rows.some((a) => a.id === r.id) && !config.retired.has(r.id));
        list(restoreDraftAgencies([...rows, ...extras], config.clients));
        error(false);
      })
      .catch(() => error(true));
  useEffect(() => {
    refresh();
    return () => clearTimeout(ref.current.timer);
  }, []);
  useEffect(() => {
    function leave(e) {
      if (m.dirty && !m.done && !readonly) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    function hide() {
      if (document.hidden && m.dirty && !m.done && !m.locked) flush();
    }
    window.addEventListener("beforeunload", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", leave);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [id]);
  function fresh(r = null) {
    clearTimeout(m.timer);
    m.done = true;
    ref.current = memory(r);
    key(ref.current.id);
    start(r);
    screen(false);
    say(r ? "saved" : "idle");
  }
  const read = async (path) => (await api("read", { id, path })).url;
  const upload = (file, signal) => {
    if (file.path) return Promise.resolve(file);
    if (!m.uploads.has(file)) {
      const task = readonly ? config.upload(file) : uploadFile(id, file, signal);
      m.uploads.set(
        file,
        task.catch((e) => {
          m.uploads.delete(file);
          throw e;
        }),
      );
    }
    return m.uploads.get(file);
  };
  async function resume(row) {
    const r = structuredClone(row);
    const current = config.clients.find((a) => a.id === r.agencyId);
    if (!current) return announce("This client is no longer available.");
    r.agency = current;
    r.s ??= { ...r.d };
    r.entry = config.entry;
    try {
      if (r.d.picture) r.d.photo = (await api("read", { id: r.id, path: r.d.picture.path })).url;
      if (r.d.memo || r.legacyMemo) {
        const path = r.d.memo?.path;
        const { url } = await api("read", { id: r.id, path });
        const file = await fetch(url).then((r) => r.blob());
        const doc = new File([file], r.legacyMemo || r.d.memo.name, { type: r.d.memo?.type || file.type });
        await config.openReader();
        const sheets = await window.readLocalMemo(
          doc,
          new AbortController().signal,
          () => {},
          () => {},
        );
        r.s.pages = sheets.pages;
      if (readonly && r.example) r.s.refs=sheets.refs || {};
        r.d.file = r.s.file = doc.name;
        if (!path) r.d.memo = doc;
      }
      fresh(r);
      reopen(r);
    } catch {
      announce("Couldn’t open the saved attachments. Try again.");
    }
  }
  async function retire(uid) {
    if (!uid.startsWith("legacy-") || readonly || config.retired.has(uid)) return;
    await discardDraftAction(uid.slice(7));
    config.retired.add(uid);
  }
  function snapshot(c) {
    return {
      d: c.d,
      s: c.s,
      fund: c.fund,
      out: c.out,
      entry: c.entry,
      agencyId: c.agency.id,
      mail: { copies: c.mail?.copies || {} },
      scroll: document.getElementById("scroller")?.scrollTop || 0,
      viewport: innerWidth,
      panel: c.panel,
      tucked: c.tucked,
      studio: c.studio,
      edits: { ...c.drafts.current },
      review: !!m.review,
      reviewY: m.reviewY,
      sections: { ...m.sections },
      check: c.problems[0]?.[1] || "",
    };
  }
  function queue(c) {
    if (m.done || m.locked) return;
    m.ctx = c;
    m.dirty = true;
    clearTimeout(m.timer);
    say("saving");
    m.timer = setTimeout(() => flush(), 800);
  }
  function flush(_, context = m.ctx) {
    if (!context || m.done) return Promise.resolve(false);
    clearTimeout(m.timer);
    const row = snapshot(context);
    const run = async () => {
      if (m.done) return false;
      say("saving");
      const d = { ...row.d };
      if (d.photoBlob) d.picture = await upload(d.photoBlob);
      if (d.memo) d.memo = await upload(d.memo);
      // Retain the latest removal until Undo is replaced or the draft is closed.
      if (d.undoPaper) d.undoPaper = await upload(d.undoPaper);
      if (d.papers) d.papers = await Promise.all(d.papers.map((f) => upload(f)));
      const payload = clean({ ...row, d });
      const result = await api("save", { id, revision: m.revision, agencyId: row.agencyId, payload });
      if (result.result) {
        m.existing = result.result;
        say("existing");
        return true;
      }
      m.revision = result.revision;
      m.saved = payload;
      await retire(id);
      if (!m.done) {
        list((prev) => [
          { ...payload, id, at: Date.now(), agency: context.agency, revision: m.revision },
          ...prev.filter((p) => p.id !== id),
        ]);
        m.dirty = m.ctx !== context && !m.locked;
        say(m.dirty ? "saving" : "saved");
      }
      return true;
    };
    m.pending = m.pending.then(run).catch((e) => {
      m.failure = e.message;
      say("failed");
      return false;
    });
    return m.pending;
  }
  async function drop(r) {
    if (r.id === id) {
      clearTimeout(m.timer);
      await m.pending;
    }
    try {
      await api("discard", { id: r.id, revision: r.id === id ? m.revision : r.revision });
      await retire(r.id);
      if (r.id === id) m.done = true;
      list((rows) => rows.filter((p) => p.id !== r.id));
      return true;
    } catch {
      return false;
    }
  }
  function accept(result) {
    if(!result?.id) return result;
    m.done=true;
    m.dirty=false;
    clearTimeout(m.timer);
    list(prev=>prev.filter(r=>r.id!==id));
    return {record:result};
  }
  async function checkStatus() {
    try {
      const { result } = await api("status",{id});
      if(result?.id) return accept(result);
      return {error:"No saved sale was found. Your draft is safe. You can try again."};
    } catch {
      return { uncertain:true };
    }
  }
  async function submit(c, duplicateId) {
    if (m.locked) return { error: "Already saving." };
    clearTimeout(m.timer);
    m.locked = true;
    try {
      const d = readonly ? c.d : await preparePeople(c.d, c.fund);
      if (!(await flush(true, { ...c, d }))) throw Error(m.failure || "Couldn’t save your draft.");
      if(m.existing) return accept(m.existing);
      try {
        const {result} = await api("create",{ id, revision:m.revision, duplicateId, reviewVersion:config.reviewVersion });
        if (!result) return {uncertain:true};
        return accept(result);
      } catch(error) {
        if (error.status && error.status < 500) throw error;
        return {uncertain:true};
      }
    } catch (e) {
      return { error: e.message || "Check your connection and try saving again." };
    } finally {
      m.locked = false;
    }
  }
  return {
    id,
    m,
    config,
    loading,
    screen,
    overlay,
    status,
    rows,
    drafts: rows,
    fault,
    refresh,
    resume,
    drop,
    queue,
    flush,
    fresh,
    upload,
    read,
    submit,
    checkStatus,
    request: api,
    writeMail: async (c) => {
      m.ctx = c;
      if (!(await flush(true, c))) throw Error(m.failure || "Couldn’t save the email.");
    },
    saveExit: async (exit) => {
      if (await flush()) exit();
    },
  };
}
