import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/themes.css";
import "@/components/futureglass/futureglass.css";
import "@/components/futureglass/hub.css";
import "@/components/ui/future-glass-search.css";
import "@/app/agent/styles/shell-futureglass.css";
import "../operational-checks/preview.css";
import "@/components/hub/operational-checks.css";
import "@/components/focus/client-care/care.css";
import ClientCare from "./ClientCare";

export default async function Page() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  return <ClientCare />;
}
