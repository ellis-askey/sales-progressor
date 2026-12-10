import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { getDesignAlignment, getFutureglassApprovals, isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import { resolveAgentSession } from "@/lib/agent-session";
import { appColourCss } from "@/lib/agent/brand-theme";
import { CanonicalTheme } from "./CanonicalTheme";
import "@/app/agent/styles/shell-futureglass.css";
import { NavigationMenuSpecimen } from "./NavigationMenuSpecimen";
import { NavigationVisibilitySpecimen } from "./NavigationVisibilitySpecimen";
import { ReminderPropertyHeaderSpecimen, ReminderRowSpecimen } from "./RemindersRowSpecimens";
import { RemindersAttentionCardSpecimen, RemindersUpcomingCardSpecimen, RemindersAutopilotCardSpecimen, RemindersChasedCardSpecimen, RemindersSnoozedCardSpecimen } from "./RemindersCardSpecimens";
import { RemindersSearchSpecimen } from "./RemindersSearchSpecimen";
import { RoleAvatarSpecimen } from "@/app/dev/components/align/library/RoleAvatarSpecimen";

import { NewSaleSpecimen, NotificationsSpecimen, RefreshSpecimen } from "./TopBarSpecimens";

import { HubAttentionMoreSpecimen, HubAttentionPropertySpecimen, HubAttentionRequirementSpecimen, HubAttentionTabsSpecimen, HubReminderActionsSpecimen, HubReminderPopoverSpecimen, HubEmptyPopoverSpecimen } from "./HubAttentionSpecimens";

import { NeutralCardEmpty, PositiveEmpty, PositiveEmptyIcon } from "@/app/dev/components/align/hub/states";

import { FullAttentionSpecimen, FullDiarySpecimen, FullWeatherSpecimen } from "./HubCardSpecimens";

import { FullPipelineSpecimen, PipelineExchangeTrendSpecimen, PipelineStagesSpecimen } from "./PipelineSpecimens";

import {
  ForecastBarsSpecimen, FullActivitySpecimen, FullForecastSpecimen, FullServiceSplitSpecimen, FullWinsSpecimen, FullYourClientsSpecimen,
  ServiceSplitChartSpecimen, ServiceSplitLegendSpecimen,
} from "./LowerHubSpecimens";

import { ClockCounterClockwise } from "@phosphor-icons/react/dist/ssr";

import { CalendarDateReplay, ReducedMotionPreview, ReplayPreview } from "./ReplayPreview";

import { CHART_PRESENTATION_RULES } from "@/app/dev/components/align/standards";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CanonicalViews, type CanonicalView } from "./CanonicalViews";
import { DesignRules } from "./DesignRules";
import { CANONICAL_INDEX } from "./discovery";
import { CanonicalAcceptance, type CanonicalRegistration } from "./CanonicalAcceptance";

export const metadata = { robots: { index: false, follow: false } };

type Specimen = {
  id: string;
  title: string;
  example: ReactNode;
  wide?: boolean;
  replay?: boolean;
  usage: string;
  implementation: string;
};

// Add each approved example here using the same component the application renders.
const specimens: Specimen[] = [
  {
    id: "reminders-property-header",
    title: "Reminders property group header",
    wide: true,
    example: <ReminderPropertyHeaderSpecimen />,
    usage: "Groups reminders by property and exposes bulk actions. Expand the header to see a reminder in context.",
    implementation: "ReminderPropertyHeader · ReminderBulkActions",
  },
  {
    id: "reminders-expanded-row",
    title: "Expanded reminder row",
    wide: true,
    example: <ReminderRowSpecimen />,
    usage: "Shows the requirement, urgency, context, recipient and individual actions beneath a property header.",
    implementation: "ReminderRow · ReminderActiveActions",
  },
  {
    id: "reminders-search-field",
    title: "Reminders search",
    example: <RemindersSearchSpecimen />,
    usage: "Uses the standalone search field from Reminders. Type to reveal Clear search.",
    implementation: "SearchField · value, onChange, placeholder, ariaLabel",
  },
  {
    id: "role-avatar-fallbacks",
    title: "Profile picture fallbacks by role",
    wide: true,
    example: <RoleAvatarSpecimen />,
    usage: "Uses the Align role colours and initials for estate agents, sales progressors, solicitors, buyers, sellers and mortgage brokers, with a neutral fallback for an unknown role. Focus or open an avatar to see the role.",
    implementation: "AvatarIdentity · ContactAvatar, role-avatar.css",
  },
  {
    id: "navigation-visibility-expanded",
    title: "Sales visibility · expanded",
    example: <NavigationVisibilitySpecimen labelled />,
    usage: "Place the neutral travelling selector below Search in the expanded and mobile navigation when the existing account gate permits it.",
    implementation: "FutureGlassVisibilitySelector · labelled, mode, onChange",
  },
  {
    id: "navigation-visibility-collapsed",
    title: "Sales visibility · collapsed",
    example: <NavigationVisibilitySpecimen labelled={false} />,
    usage: "Shows the active sales scope in the rail. Open the shared popover to choose a scope.",
    implementation: "FutureGlassVisibilitySelector · labelled, mode, onChange",
  },
  {
    id: "navigation-menu-pending-work",
    title: "Navigation menu button",
    example: <NavigationMenuSpecimen />,
    usage: "Opens the Future Glass navigation on compact screens. The coral dot indicates that one or more sections need attention.",
    implementation: "NavigationMenuButton · hasPendingWork, navOpen, onOpenNav",
  },
  {
    id: "top-bar-refresh",
    title: "Refresh data",
    example: <RefreshSpecimen />,
    usage: "Refreshes the current workspace. Click the example to see the disabled, spinning state.",
    implementation: "TopBarRefreshButton · refreshing, onRefresh",
  },
  {
    id: "top-bar-notifications",
    title: "Updates bell",
    example: <NotificationsSpecimen />,
    usage: "Opens recent file updates. Unread updates fill the bell in coral and display a count.",
    implementation: "AgentBellButton · count, onClick, triggerClassName",
  },
  {
    id: "top-bar-new-sale",
    title: "New sale",
    example: <NewSaleSpecimen />,
    usage: "Starts the new sale flow when offered as the page’s main action.",
    implementation: "TopBarActionButton · label, Icon, onAction",
  },
  {
    id: "hub-attention-tabs",
    title: "Attention card tabs",
    wide: true,
    example: <HubAttentionTabsSpecimen />,
    usage: "Switches between Hub reminders, surveys and enquiries. Counts and urgency dots stay visible on unselected tabs when there is work to do.",
    implementation: "AttentionTabs · section, onSelect, options",
  },
  {
    id: "hub-attention-requirement",
    title: "Reminder urgency",
    example: <HubAttentionRequirementSpecimen />,
    usage: "Shows a reminder’s urgency beneath its milestone. The text carries the meaning alongside the dot.",
    implementation: "AttentionRequirement · line, urgency, label",
  },
  {
    id: "hub-attention-property",
    title: "Property address link",
    example: <HubAttentionPropertySpecimen />,
    usage: "Shows the street address above the town and postcode. In Hub, it opens the property file in a new tab.",
    implementation: "AttentionPropertyLink · address, href",
  },
  {
    id: "hub-reminder-actions",
    title: "Reminder row actions",
    example: <HubReminderActionsSpecimen />,
    usage: "Groups Snooze, the account-coloured Chase action, and More actions for an individual reminder.",
    implementation: "ReminderRowActions · onSnooze, onChase, onMarkChased, onConfirm",
  },
  {
    id: "hub-attention-more",
    title: "More results link",
    example: <HubAttentionMoreSpecimen />,
    usage: "Uses the account’s primary colour and opens the full list in a new tab.",
    implementation: "AttentionMoreLink · count, href",
  },
  {
    id: "hub-reminder-popover",
    title: "Reminder actions popover",
    example: <HubReminderPopoverSpecimen />,
    usage: "Open More actions to log a chase or record the date a step was completed.",
    implementation: "ReminderActionsPopover · onMarkChased, onConfirm",
  },
  {
    id: "action-popover-surface",
    title: "Blank action popover",
    example: <HubEmptyPopoverSpecimen />,
    usage: "Shows the shared popup material in light and dark mode.",
    implementation: "ActionPopoverSurface",
  },
  {
    id: "diary-positive-empty",
    replay: true,
    title: "Positive empty state",
    example: <PositiveEmpty heading="Nothing in the diary today" text="No exchanges or completions scheduled." />,
    usage: "Use when the diary has loaded and there are no exchanges or completions scheduled for today.",
    implementation: "PositiveEmpty · heading, text",
  },
  {
    id: "positive-empty-icon",
    replay: true,
    title: "Positive empty-state icon tile",
    example: <PositiveEmptyIcon />,
    usage: "The green check and its container. Pair it with a text label that explains the positive state.",
    implementation: "PositiveEmptyIcon",
  },
  {
    id: "calendar-date-tile",
    title: "Calendar date tile",
    example: <CalendarDateReplay />,
    usage: "Shows the month, day and weekday in the diary header, using the Europe/London timezone.",
    implementation: "CalendarDateTile · dateISO, size",
  },
  {
    id: "pipeline-stage-chart",
    replay: true,
    title: "Pipeline stage chart",
    wide: true,
    example: <PipelineStagesSpecimen />,
    usage: "Shows counts and supporting notes across the sales lifecycle. Each stage links to Files.",
    implementation: "PipelineStages · stages",
  },
  {
    id: "pipeline-exchange-trend",
    title: "Eight-week exchange trend",
    example: <PipelineExchangeTrendSpecimen />,
    usage: "Shows exchange activity across eight weeks. The last dot marks the latest week.",
    implementation: "PipelineExchangeTrend · values",
  },
  {
    id: "exchange-forecast-bars",
    replay: true,
    title: "Exchange forecast chart",
    wide: true,
    example: <ForecastBarsSpecimen />,
    usage: "Shows expected exchanges by week, with fees when available.",
    implementation: "ForecastBars · f",
  },
  {
    id: "service-split-donut",
    replay: true,
    title: "Service split donut",
    example: <ServiceSplitChartSpecimen />,
    usage: "Shows self-managed and team-managed files, with the active total in the centre.",
    implementation: "ServiceSplitChart · i",
  },
  {
    id: "service-split-legend",
    title: "Service split legend",
    example: <ServiceSplitLegendSpecimen />,
    usage: "Labels each series and shows its count, share and available fee information.",
    implementation: "ServiceSplitLegend · i",
  },
  {
    id: "neutral-card-empty",
    replay: true,
    title: "Neutral card empty state",
    example: <NeutralCardEmpty icon={<ClockCounterClockwise size={22} />} heading="No recent activity" text="Updates across your files will appear here as they happen." />,
    usage: "Use when a card has loaded and has no records to show.",
    implementation: "NeutralCardEmpty · icon, heading, text",
  },
];

const remindersCards = [
  { id: "reminders-card-attention", title: "Needs your attention", Component: RemindersAttentionCardSpecimen },
  { id: "reminders-card-upcoming", title: "Coming up", Component: RemindersUpcomingCardSpecimen },
  { id: "reminders-card-autopilot", title: "On autopilot", Component: RemindersAutopilotCardSpecimen },
  { id: "reminders-card-chased", title: "Chased", Component: RemindersChasedCardSpecimen },
  { id: "reminders-card-snoozed", title: "Snoozed", Component: RemindersSnoozedCardSpecimen },
] as const;

const hubCards = [
  { id: "hub-card-attention", title: "Needs your attention", Component: FullAttentionSpecimen, wide: true },
  { id: "hub-card-diary", title: "Today’s diary", Component: FullDiarySpecimen },
  { id: "hub-card-weather", title: "Weather", Component: FullWeatherSpecimen },
  { id: "hub-card-pipeline", title: "Pipeline", Component: FullPipelineSpecimen, wide: true },
  { id: "hub-card-wins", title: "Wins", Component: FullWinsSpecimen },
  { id: "hub-card-forecast", title: "Exchange forecast", Component: FullForecastSpecimen },
  { id: "hub-card-service-split", title: "Service split", Component: FullServiceSplitSpecimen },
  { id: "hub-card-clients", title: "Your clients", Component: FullYourClientsSpecimen },
  { id: "hub-card-activity", title: "Recent activity", Component: FullActivitySpecimen },
];

const acceptanceReports: Record<string, { title: string; path: string; read: () => Promise<string> }> = {
  hub: { title: "Hub acceptance", path: "docs/design-system/HUB_ACCEPTANCE.md", read: () => readFile(join(process.cwd(), "docs/design-system/HUB_ACCEPTANCE.md"), "utf8") },
  chains: { title: "Chains acceptance", path: "docs/design-system/CHAINS_ACCEPTANCE.md", read: () => readFile(join(process.cwd(), "docs/design-system/CHAINS_ACCEPTANCE.md"), "utf8") },
  todo: { title: "To-Do acceptance", path: "docs/FUTURE_GLASS_TODO_ACCEPTANCE.md", read: () => readFile(join(process.cwd(), "docs/FUTURE_GLASS_TODO_ACCEPTANCE.md"), "utf8") },
  "automated-emails": { title: "Automated emails acceptance", path: "docs/design-system/AUTOMATED_EMAILS_ACCEPTANCE.md", read: () => readFile(join(process.cwd(), "docs/design-system/AUTOMATED_EMAILS_ACCEPTANCE.md"), "utf8") },
};

export default async function CanonicalPage({ searchParams }: {
  searchParams: Promise<{ view?: string; discipline?: string; source?: string; report?: string; inspect?: string }>;
}) {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();

  const params = await searchParams;
  const view: CanonicalView = params.view === "design-rules" || params.view === "acceptance" ? params.view : "components";
  const { appColour } = await resolveAgentSession();
  let content = <ComponentsView />;

  if (view === "design-rules") {
    content = <DesignRules discipline={params.discipline} source={params.source} decisions={await getDesignAlignment()} />;
  } else if (view === "acceptance") {
    const [alignment, approvals] = await Promise.all([getDesignAlignment(), getFutureglassApprovals()]);
    const coverage = alignment.coverage && typeof alignment.coverage === "object"
      ? alignment.coverage as Parameters<typeof CanonicalAcceptance>[0]["coverage"] : {};
    const source = params.report && Object.prototype.hasOwnProperty.call(acceptanceReports, params.report) ? acceptanceReports[params.report] : undefined;
    const report = source ? {
      title: source.title,
      content: <Markdown remarkPlugins={[remarkGfm]}>{await source.read().catch(() => "The source is unavailable in this checkout.")}</Markdown>,
    } : undefined;
    const registrations: CanonicalRegistration[] = [
      ...specimens.map(({ id, title, example }) => ({ id, title, example, kind: "Component" as const })),
      ...remindersCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
      ...hubCards.map(({ id, title, Component }) => ({ id, title, example: <Component />, kind: "Complete card" as const })),
    ];
    content = <CanonicalAcceptance registrations={registrations.filter(({ id }) => CANONICAL_INDEX[id]?.gallery)} inspect={params.inspect} coverage={coverage} approvals={approvals} report={report} />;
  }

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: appColourCss(appColour) }} />
      <CanonicalTheme>
        <CanonicalViews view={view} />
        {content}
      </CanonicalTheme>
    </>
  );
}

function ComponentsView() {
  return (
    <>
      <h1 className="text-xl font-semibold">Canonical components</h1>
      {specimens.length === 0 ? (
        <p className="text-sm">No components added yet.</p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {specimens.map(({ id, title, example, usage, implementation, wide, replay }) => (
            <section key={id} id={id} aria-labelledby={`${id}-title`} className={`fg-surface min-w-0 space-y-3 rounded-xl p-3${wide ? " sm:col-span-2" : ""}`}>
              <h2 id={`${id}-title`} className="text-sm font-semibold">{title}</h2>
              {replay ? <ReplayPreview>{example}</ReplayPreview> : example}
              <details>
                <summary className="w-fit cursor-pointer rounded-sm text-xs text-[var(--agent-text-secondary)] focus-visible:outline-2 focus-visible:outline-offset-2">
                  Details
                </summary>
                <div className="mt-2 space-y-2">
                  <p className="text-sm">{usage}</p>
                  <code className="block break-words text-xs">{implementation}</code>
                </div>
              </details>
            </section>
          ))}
        </div>
      )}
      <section aria-labelledby="reminders-card-previews">
        <h2 id="reminders-card-previews" className="mb-4 text-lg font-semibold">Reminders cards</h2>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {remindersCards.map(({ id, title, Component }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className="min-w-0 space-y-2">
              <h3 id={id + "-title"} className="text-sm font-semibold">{title}</h3>
              <Component />
            </section>
          ))}
        </div>
      </section>

      <section aria-labelledby="hub-card-previews">
        <h2 id="hub-card-previews" className="mb-4 text-lg font-semibold">Hub cards</h2>
        <details className="mb-4 text-sm">
          <summary className="w-fit cursor-pointer">Chart presentation rules</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {CHART_PRESENTATION_RULES.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
          <ReducedMotionPreview />
        </details>
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {hubCards.map(({ id, title, Component, wide }) => (
            <section key={id} id={id} aria-labelledby={id + "-title"} className={wide ? "min-w-0 lg:col-span-2" : "min-w-0"}>
              <h3 id={id + "-title"} className="mb-2 text-sm font-semibold">{title} preview</h3>
              <Component />
            </section>
          ))}
        </div>
      </section>
    </>
  );
}
