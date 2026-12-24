import {getSession} from "@/lib/session";
import {taskViewer} from "@/lib/services/task-routing";
import {PreviewPhotoProvider} from "../canonical/HubWorkSpecimens";
import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/themes.css";
import "@/components/futureglass/futureglass.css";
import "@/components/futureglass/hub.css";
import "@/components/ui/future-glass-search.css";
import "./preview.css";
import ChecksPreview from "./ChecksPreview";

export default async function Page() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  const session=await getSession();
  const viewer=session?await taskViewer(session):null;
  return <PreviewPhotoProvider image={viewer?.image??null}><ChecksPreview /></PreviewPhotoProvider>;
}
