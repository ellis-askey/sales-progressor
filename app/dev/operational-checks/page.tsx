import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/themes.css";
import "@/components/futureglass/futureglass.css";
import "@/components/futureglass/hub.css";
import "./preview.css";
import ChecksPreview from "./ChecksPreview";

export default async function Page() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  return <ChecksPreview />;
}
