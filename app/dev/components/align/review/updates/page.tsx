import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import { UpdatesReview } from "./UpdatesReview";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/shell-futureglass.css";
import "@/app/agent/styles/glass-drawer.css";
import "@/app/agent/styles/agent-hover-link.css";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function UpdatesReviewPage() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  return <UpdatesReview />;
}
