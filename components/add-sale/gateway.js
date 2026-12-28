import { useEffect, useState } from "react";
import { same, proOf } from "./file-model";
import { styleFor } from "./post";

async function json(url, options) {
  const res = await fetch(url, options);
  let data;
  try {
    data = await res.json();
  } catch {
    throw Error("Check your connection and retry.");
  }
  if (!res.ok) throw Object.assign(Error(data.error || "We couldn’t save your changes."),{status:res.status});
  return data;
}
export const request = (op, body = {}, signal) =>
  json("/api/agent/sale-intake", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ op, ...body }),
    signal,
  });
const directory = (broker) => (broker ? "/api/broker-firms" : "/api/solicitor-firms");
export function useDirectory(broker, search, person, config) {
  const [list, put] = useState([]),
    [current, select] = useState(null),
    [problem, warn] = useState("");
  useEffect(() => {
    if (config.canonical) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const recommended = broker ? config.brokers : config.solicitors;
        const found = await json(directory(broker) + "?q=" + encodeURIComponent(search.trim()));
        const results = Array.from(
          new Map(
            [...recommended.filter((p) => p.name.toLowerCase().includes(search.toLowerCase())), ...found].map(
              (f) => [f.id, f],
            ),
          ).values(),
        );
        if (live) put(results.map((f) => ({ ...f, people: [], ...recommended.find((p) => p.id === f.id) })));
      } catch {
        if (live) warn("Directory unavailable. Try the search again.");
      }
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [broker, search, config]);
  useEffect(() => {
    let live = true;
    if (config.canonical) return;
    const match = list.find((f) => same(f.name, person.name));
    const id = match?.id || person.firmId;
    if (!id) {
      select(null);
      return;
    }
    json(directory(broker) + "/" + encodeURIComponent(id) + "/handlers")
      .then((rows) => {
        if (live) select({ ...match, id, people: rows.map((n) => [n.name, n.phone || "", n.email || "", n.id]) });
      })
      .catch(() => {
        if (live) warn("Couldn’t load contacts. Try choosing the firm again.");
      });
    return () => {
      live = false;
    };
  }, [person.name, person.firmId, broker, list]);
  return { list, current, problem };
}
export async function preparePeople(d, fund) {
  const data = { ...d };
  for (const key of [
    "buyerLaw",
    "sellerLaw",
    ...(fund === "Mortgage" ? ["buyerBroker"] : []),
    ...(d.onward ? ["sellerBroker"] : []),
  ]) {
    const broker = key.endsWith("Broker");
    const p = proOf(d, key.startsWith("buyer") ? "buyer" : "seller", broker);
    if (!p || (p.firmId && p.contactId && p.matched)) continue;
    const firm = await json(directory(broker), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: p.name,
        handler: { name: p.handler, email: p.email, phone: p.phone },
      }),
    });
    const handler = firm.handlers?.find((h) => same(h.name, p.handler));
    if (
      !handler ||
      (handler.email || "").toLowerCase() !== (p.email || "").toLowerCase() ||
      (handler.phone || "").replace(/\D/g, "") !== (p.phone || "").replace(/\D/g, "")
    ) {
      throw Error(
        "Check " +
          p.handler +
          " at " +
          p.name +
          ". The contact details differ from the directory. Choose the saved contact or a different handler.",
      );
    }
    data[key] = { ...p, firmId: firm.id, contactId: handler.id, matched: true, handler: handler.name };
  }
  return data;
}

export async function saveShared(c, brand, kind, style) {
  if (!c.config.canDesign || c.out) throw Error("Ask an owner or director to change this template.");
  const business = c.entry === "client";
  if (style) {
    brand.theme = styleFor(brand);
    await json(business ? "/api/agent/settings/email-theme" : "/api/agent/agency-logo", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ theme: brand.theme }),
    });
  } else {
    const templateKey = { portal: "portal_invite", weekly: "weekly_update", chase: "client_chase" }[kind];
    const content = brand[kind];
    if (!templateKey || !content) throw Error("Choose a template to edit.");
    await json("/api/agent/" + (business ? "settings/" : "") + "email-templates/save", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        templateKey,
        variant: "default",
        content: kind === "portal" ? content : { ...content, outro: content.closing },
      }),
    });
  }
  c.config.mail.design = brand;
}

export async function uploadFile(id, file, signal) {
  const meta = { type: file.type, size: file.size, name: file.name };
  const { uploadUrl, path } = await request("upload", { id, file: meta }, signal);
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "content-type": file.type, "x-upsert": "false" },
    body: file,
    signal,
  });
  if (!response.ok) throw Error("The upload failed. Try attaching the document again.");
  return { ...meta, path };
}
export async function extractMemo(file, book, signal, update, preview) {
  const pages = book.config
    .openReader()
    .then(() => window.readLocalMemo(file, signal, update, preview))
    .catch(() => null);
  const memo = await book.upload(file, signal);
  const form = new FormData();
  form.set("stored", memo.path);
  update("Checking sale details…");
  if (book.config.canonical) {
    const local = await pages;
    if (!local) throw Error("Choose a readable sample PDF.");
    return { ...local, memo };
  }
  let response = null;
  try {
    response = await json("/api/agent/memo-parse", { method: "POST", body: form, signal });
  } catch (e) {
    if (signal.aborted) throw e;
  }
  const local = await pages;
  if (!local?.pages?.length) throw Error("This document couldn’t be opened. Choose an unlocked PDF or a photo.");
  const d = { pages: local.pages, refs: {}, memo, checks: [] };
  if (!response) {
    if (!local.street && !local.pc)
      throw Error("We couldn’t find a property. Check the memo or enter the address manually.");
    const keys = Object.keys(local).filter((k) => !["refs", "pages", "checks"].includes(k) && local[k]);
    return { ...local, memo, checks: keys };
  }
  function add(k, v) {
    if (v == null || v === "") return;
    d[k] = String(v).trim();
    if (same(local[k], d[k]) && local.refs?.[k]) d.refs[k] = local.refs[k];
    if (local.checks?.includes(k) || (local[k] && !same(local[k], d[k]))) d.checks.push(k);
  }
  add("street", response.streetAddress);
  add("town", response.city);
  add("pc", response.postcode);
  if (response.purchasePricePence > 0) add("price", response.purchasePricePence / 100);
  if (response.tenure) add("tenure", response.tenure === "freehold" ? "Freehold" : "Leasehold");
  for (const [side, people, firm, prefix] of [
    ["buyer", response.purchasers, response.purchaserSolicitor, "bFirm"],
    ["seller", response.vendors, response.vendorSolicitor, "sFirm"],
  ]) {
    if (people?.length > 4)
      throw Error("This memo lists more than four people on one side. Please enter the sale manually.");
    (people || []).forEach((p, i) => {
      const k = side + (i ? i + 1 : "");
      add(k, p.companyName || p.name);
      add(k + "Phone", p.phone);
      add(k + "Email", p.email);
      if (p.companyName) {
        d[k + "Company"] = true;
        add(k + "Rep", p.name);
      }
    });
    // Preserve extra local detections for review instead of dropping an entire person.
    for (let i = (people || []).length; i < 4; i++) {
      const k = side + (i ? i + 1 : "");
      if (!local[k] || people?.some(p => same(p.companyName || p.name, local[k]))) continue;
      for (const suffix of ["", "Phone", "Email", "Rep", "Company"]) {
        if (local[k + suffix]) d[k + suffix] = local[k + suffix];
      }
      d.checks.push(k);
    }
    if (firm) {
      add(prefix, firm.firm);
      add(prefix + "Handler", firm.name);
      add(prefix + "Email", firm.email);
      add(prefix + "Phone", firm.phone);
    }
  }
  if (!d.street && !d.pc) throw Error("We couldn’t find a property. Check the memo or enter the address manually.");
  return d;
}
