"use client";

import { useState } from "react";
import { Buildings, EnvelopeSimple, Briefcase, Question, Info } from "@phosphor-icons/react";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { Button } from "@/components/arc/button/button";
import type { EntryId } from "@/lib/help/entry";
import "@/app/agent/styles/glass-drawer.css";
import "@/components/arc/cookie-consent/scope.css";
import styles from "./EntryGuide.module.css";

type Text = { title: string; answer: string; start: string; finish: string; retry: string };
export function EntryGuide({ id, copy }: { id: EntryId; copy: Text }) {
  const [open, setOpen] = useState(false);
  const register = id === "help.w001";
  const paths = [
    { icon: EnvelopeSimple, label: "Joining a team", body: copy.answer },
    { icon: Buildings, label: "Starting an estate agency", body: copy.start },
    { icon: Briefcase, label: "Progressing sales for other agencies", body: copy.finish },
  ];
  return (
    <>
      <button type="button" className={styles.trigger} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen(true)}>
        <Question size={19} aria-hidden />{copy.title}
      </button>
      <GlassDrawer open={open} onClose={() => setOpen(false)} mode="modal" theme="light"
        title={copy.title} showUnderline={false} width={465}
        footer={<div className={"arc-scope " + styles.actions}>
          <Button type="button" size="lg" variant="primary" style={{ width: "100%" }} onClick={() => setOpen(false)}>
            {register ? "Back to registration" : "Got it"}
          </Button>
        </div>}>
        <div className={styles.content}>
          {register ? paths.map(({ icon: Icon, label, body }) =>
            <div key={label} className={styles.path}>
              <Icon size={22} aria-hidden />
              <div><h3>{label}</h3><p>{body}</p></div>
            </div>
          ) : <>
            <p>{copy.answer}</p>
            <ol>{[copy.start, copy.finish].map((line, i) =>
              <li className={styles.path} key={i}><span aria-hidden>{i+1}</span><p>{line}</p></li>
            )}</ol>
          </>}
          <aside><Info size={18} aria-hidden />{copy.retry}</aside>
        </div>
      </GlassDrawer>
    </>
  );
}
