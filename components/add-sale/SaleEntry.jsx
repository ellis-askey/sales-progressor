"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useWelcomeFlow } from "@/components/welcome/WelcomeProvider";
import { isSetup } from "@/lib/welcome/model";
import { AddCardGateModal } from "@/components/progression/AddCardGateModal";
import { RelistFileModal } from "@/components/transaction/RelistFileModal";
import SaleLoading from "./SaleLoading";
import { preparePeople } from "./gateway";

const Flow = dynamic(() => import("./preview"), { ssr: false, loading: SaleLoading });
let ready;
function documentReader() {
  if (window.readLocalMemo) return Promise.resolve();
  return (ready ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/add-sale/document.js";
    script.onload = resolve;
    script.onerror = () => {
      ready = null;
      reject(Error("Document reader unavailable."));
    };
    document.head.appendChild(script);
  }));
}
const selected = (p) =>
  p
    ? {
        firmId: p.firmId,
        contactId: p.contactId,
        contactName: p.handler,
        firmName: p.name,
        phone: p.phone,
        email: p.email,
      }
    : null;
function relistProps(existing, d, c) {
  const seller = ["seller", "seller2", "seller3", "seller4"]
    .filter((k) => d[k])
    .map((k) => ({
      name: d[k + "Rep"] || d[k],
      companyName: d[k + "Company"] ? d[k] : undefined,
      email: d[k + "Email"],
      phone: d[k + "Phone"],
    }));
  const sellerNames = seller.map((s) => s.name).join(" and ");
  const amount = d.basis === "fixed" && d.fixedFee ? Math.round(+d.fixedFee * 100) : undefined;
  const percent = d.basis !== "fixed" && d.pctFee ? Number(d.pctFee) : undefined;
  const tenure = d.tenure.toLowerCase();
  return {
    transactionId: existing.duplicateId,
    intakeTransfer: {
      ref: { id:c.book.id, revision:c.book.m.revision },
      joint: ["buyer2","buyer3","buyer4"].map(k=>d[k]).filter(Boolean),
      memo: d.memo?.name,
      papers: (d.papers || []).map(p=>p.name),
      photo: !!d.picture && !existing.fileHasPhoto,
      receipts: [d.sellerReceived && "seller", d.buyerReceived && "buyer"].filter(Boolean)
    },
    inChain: existing.inChain,
    previousPurchasePrice: existing.previousPurchasePrice,
    initialBuyerName: d.buyerRep || d.buyer,
    initialBuyerPhone: d.buyerPhone,
    initialBuyerEmail: d.buyerEmail,
    initialSolicitor: selected(d.buyerLaw),
    initialBroker: c.fund === "Mortgage" ? selected(d.buyerBroker) : null,
    initialPricePence: d.price ? Math.round(d.price * 100) : null,
    initialPurchaseType:
      c.fund === "Mortgage" ? "mortgage" : c.fund === "Cash" ? "cash_buyer" : "cash_from_proceeds",
    catchUpdates: {
      apply: {
        agentFeeAmount: amount,
        agentFeePercent: percent,
        agentFeeIsVatInclusive: amount || percent ? d.vat === "inc" : undefined,
        note: d.note || null,
        assignToUserId: d.owner || null,
        enteredTenure: tenure,
        enteredIsShareOfFreehold: !!d.share,
        enteredVendorContacts: seller,
        enteredVendorSolicitorFirmId: d.sellerLaw?.firmId,
        enteredVendorSolicitorContactId: d.sellerLaw?.contactId,
        photoStoragePath: null, // transferred by the server after ownership checks
      },
      safeUpdates: [
        ...(d.note ? [{ label: "Note", value: d.note }] : []),
        ...(amount || percent ? [{ label: "Commission", value: amount ? "£" + amount / 100 : percent + "%" }] : []),
        ...(d.owner ? [{ label: "File owner", value: c.config.agents.find((u) => u.id === d.owner)?.name }] : []),
      ],
      conflicts: {
        tenure: tenure !== existing.fileTenure ? { entered: d.tenure, file: existing.fileTenure } : undefined,
        seller:
          sellerNames &&
          existing.fileVendorName &&
          sellerNames.toLowerCase() !== existing.fileVendorName.toLowerCase()
            ? { file: existing.fileVendorName, entered: sellerNames }
            : undefined,
        onward: d.links?.some((n) => n.side === "up")
          ? { file: existing.inChain ? "Existing chain" : "No chain", entered: "New onward links" }
          : undefined,
      },
    },
  };
}
export default function SaleEntry({ config: initial }) {
  const router = useRouter(),
    welcome = useWelcomeFlow();
  const [config, mount] = useState(null),
    [card, gate] = useState(!!(initial.canonical && initial.specimen?.gate)),
    [relist, setRelist] = useState(null);
  const seen = useRef(false),
    paid = useRef(false),
    live = useRef(initial);
  live.current = initial;
  useEffect(() => {
    const timer = setTimeout(() => {
      if (seen.current) return;
      seen.current = true;
      const first = initial.canonical
        ? initial.entry === "welcome"
        : initial.entry !== "client" &&
          welcome?.account &&
          welcome.account.step !== "complete" &&
          isSetup(welcome.account.kind);
      const intent = first && !initial.canonical ? welcome.take() : null;
      const handoff =
        intent?.kind === "memo"
          ? { file: intent.file }
          : intent
            ? { street: intent.street || "", town: intent.town || "", pc: intent.postcode, manual: true }
            : initial.handoff;
      const entry = first ? "welcome" : initial.entry;
      const route = (id) => "/agent/transactions/" + id;
      const cfg = {
        ...initial,
        entry,
        handoff,
        retired: new Set(),
        refreshReview: (settings) => mount(prev => ({...prev, ...settings})),
        dark: initial.dark ?? document.querySelector(".agent-shell-root")?.dataset.theme === "dark",
        gate: () => {
          if ((live.current.needsCard || live.current.salesNotice) && !paid.current) {
            gate(true);
            return true;
          }
          return false;
        },
        open: initial.open || ((id) => router.push(route(id))),
        openBilling: initial.openBilling || (() => router.push("/agent/account/billing#payment-method")),
        leave: initial.leave || (() => router.push(entry === "client" ? "/agent/clients" : "/agent/hub")),
        prefetch: (r) => {
          if (!initial.canonical) router.prefetch(first ? "/agent/hub" : route(r.id));
        },
        complete:
          initial.complete ||
          (async (result, d) => {
            if (first) {
              await welcome.created({
                id: result.id,
                address: [d.street, d.town, d.pc].filter(Boolean).join(", "),
                mos: !!result.mosAutoConfirmed,
                chainFailed: !!result.chainFailed,
              });
              return;
            }
            router.replace(
              route(result.id) +
                (result.mosAutoConfirmed ? "?mosConfirmed=1" : "?newFile=1") +
                (result.chainFailed ? "&chainSetupFailed=1" : ""),
            );
          }),
        relist: async (existing, c) => {
          try {
            await c.book.m.pending;
            const d = initial.canonical ? c.d : c.book.m.saved?.d ?? await preparePeople(c.d, c.fund);
            const props = relistProps(existing, d, c);
            setRelist({
              ...props,
              demo:!!initial.canonical,
              previewFollowUp: !!initial.canonical && !!initial.specimen?.followUp,
              onRelisted: async () => {
                c.book.m.done = true;
                c.book.m.dirty = false;
                setRelist(null);
                await cfg.complete({ id: existing.duplicateId }, d);
              },
            });
          } catch (e) {
            c.tell(e.message);
          }
        },
      };
      cfg.openReader = documentReader;
      documentReader().catch(() => {});
      mount(cfg);
    }, 0);
    return () => clearTimeout(timer);
  }, [initial, welcome, router]);
  useEffect(() => {
    if (!config) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [config]);
  if (!config) return <SaleLoading />;
  return createPortal(
    <>
      <div inert={card || !!relist}>
        <Flow config={config} />
      </div>
      {card && (
        <AddCardGateModal
          glass
          demo={!!initial.canonical}
          publishableKey={initial.publishableKey}
          preview={initial.cardGatePreview}
          notice={initial.salesNotice}
          returnPath="/agent/transactions/new"
          onSaved={() => {
            paid.current = true;
          }}
          onClose={() => {
            gate(false);
            if (!initial.canonical) router.refresh();
            else initial.leave();
          }}
        />
      )}
      {relist && <RelistFileModal open glass {...relist} onClose={() => {setRelist(null); if(initial.canonical && initial.specimen)initial.leave();}} />}
    </>,
    document.body,
  );
}
