import "server-only";
import {prisma} from "@/lib/prisma";
import {guides,validCopy,type Copy} from "@/lib/command/help/registry";
import {evidence} from "@/lib/command/help/evidence";
import {isEntry,type EntryId} from "@/lib/help/entry";
import {progressionBusinessesEnabled} from "@/lib/progression/flags";
import styles from "./HelpPanel.module.css";

// Only rendered by the relevant server page after its existing access checks.
export async function EntryHelp({id}:{id:EntryId}){
  if(!isEntry(id)||id==="help.w001"&&!progressionBusinessesEnabled())return null;
  const g=guides.find(v=>v.id===id);
  if(!g)return null;
  try{
    const [r]=await prisma.$queryRaw<{copy:Copy;fingerprint:string}[]>`SELECT r.copy,r.fingerprint
      FROM "HelpRelease" l JOIN "HelpRevision" r USING(guide,version)
      WHERE l.guide=${id} AND r.decision='approved'`;
    if(!r?.fingerprint||!validCopy(g,r.copy)||r.fingerprint!==(await evidence()).fingerprints[id])return null;
    const {title,answer,start,finish,retry}=r.copy;
    return <details className={styles.entry}><summary>{title}</summary>
      <p>{answer}</p><ol><li>{start}</li><li>{finish}</li></ol><p>{retry}</p></details>
  }catch{return null}
}
