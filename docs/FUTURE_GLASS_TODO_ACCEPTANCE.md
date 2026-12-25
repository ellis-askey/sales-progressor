# Future Glass To-Do acceptance

Visual direction approved on 9 December 2026. Keep the approved layout. Functional, accessibility and release sign-off remain open.

## Evidence

| Status | Area | Evidence |
| --- | --- | --- |
| Verified | Canonical sources | Task and review completion use Checkbox. Interactive dates use TaskScheduleMenu with DateField and Popover. The task menu uses PopoverMenuItem. Assignment uses the gated assignee query, SearchField and role avatars. Property selection uses TaskPropertyPicker. Activity uses TimelineIcon and AvatarIdentity. Daily progress uses AnimatedNumber and ProgressBar. Collection navigation uses GlassTabs. The wide detail panel and GlassDrawer share the editor. Empty and error states use Hub primitives. ShellFeedback is the feedback source. |
| Verified | Development fixtures | The shared Align and To-Do specimen can render populated agency and progression workflows, empty collections, scheduled work complete, loading, one or many tasks and failed saves. Browser checks showed the loading skeleton and completed-work states, and confirmed that a failed save restores the draft and announces the error. Browser checks exercised 390px, 1050px and 1440px content widths in both themes. An open task retained its activity when its wide detail panel moved to the compact drawer. Escape closed the drawer. The compact workspace fit after resize motion settled. The transient motion path remains open. The To-Do section rendered within Align and all 30 recursive dependency records resolved. A synthetic manual review completed, moved into completed history, reopened and returned to Due now. Collapsed Future Glass review sections are inert during keyboard navigation. Six focused Jest suites passed 74 tests. |
| Verified | Prior signed-in checks | Shell clearance and selected rendered field states were checked. Dark fields retained neutral backgrounds on focus. The private assignee request returned 200 and eligible selection worked in both unlinked and property-linked unsaved drafts. The light Notes field also retained its fill on focus while its border and shadow changed. The previous appearance round trip rendered the legacy Current tabs and restored Future Glass. |
| Not verified | Functional and responsive sign-off | Two-way property-file consistency across genuine writes, assignee retry and other signed-in roles, review mutations, all reference layouts at identical widths and zoom, full viewport × rail × theme matrix, touch, complete focus order, assistive technology and reduced-motion verification remain open. Fixtures make no production changes and send no messages. |
| Not applicable | New notifications and automated history backfill | This audit has no approved new notification or backfill policy. Preserve existing behavior. |

## Product decisions still open

Projects, labels, priorities and saved filters are proposed capabilities. The current assignment picker offers the existing authorised scope. Broader delegation and visibility, shared project membership and notification rules require separate approval. Activity currently shows stored creation, completion and most recent progress facts. A persisted event history with actor, retention and historical visibility rules requires a separate architecture decision. ManualTask remains authoritative for the workspace and property files. Boardwalk remains standalone.

## Separate Reminders development incident

The local Turbopack development log reported a missing module factory for FloatingDock during an edited dev session on /agent/work-queue. A subsequent cold signed-in load on localhost rendered the Reminders toolbar inside the Future Glass shell without an error page. Evidence supports a development hot-reload incident. A clean production build and equivalent route smoke test remain unverified. No Reminders source change was needed for the cold load.

## To Do acceptance fixes for review (local changes based on ed901106)

Universal release remains off. Current remains available for rollback. Shared task and review rules also apply to Current, so switching views alone would retain those changes.

Canonical review points under /dev/canonical?view=todo are todo-card-collection, todo-card-reviews, todo-card-progress, todo-card-upcoming and todo-card-requests. Check creator-only deletion, the assigned person's completion controls, dated and undated requests, personal reviews and retained drafts. The review controls use the shared SplitButton, DateField, Input and AgentTextarea.

Seven focused suites passed (58 tests). TypeScript reported no errors in the 17 checked files. Chromium with sample records and simulated server actions covered light and dark at 320, 390, 768, 1050, 1169, 1170, 1440 and 1920 px. Additional interaction checks covered switching tasks, protecting drafts, date validation, deletion, loading, empty and long lists, and personal review creation. No live account data was changed.

Outstanding checks before release include signed-in roles and account switching, real persistence and handover notifications, large-account load time, physical mobile devices, assistive technology and deployment rollback.
