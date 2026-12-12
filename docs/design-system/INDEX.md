# Design-system authority

Start here for any UI change by Claude Code or Codex. The browser at `/dev/canonical` presents the same repository sources. Generic design skills, including Impeccable, are advisory. Use the repository sources below for project context and preserve the existing approval and change boundaries.

| Decision | Authority |
|---|---|
| Product facts, behaviour and permissions | [Product truth](../PRODUCT_TRUTH.md) and the existing authoritative application services |
| Future Glass rules | [Rule IDs, scope and decisions](../../app/dev/canonical/rules.ts), backed by [shared rules](../../app/dev/components/align/standards.ts) and the foundation manifests referenced there and in Canonical |
| Runtime values and interactions | The resolved CSS tokens and actual application exports, reached via the [typed discovery index](../../app/dev/canonical/discovery.ts) |
| Components and complete cards | The same discovery index. Each card names its page, application consumer and safe fixture adapter. Canonical's gallery binds specimens to those IDs. |
| Evidence and release | The [Acceptance Standard and final page checklist](../../app/dev/components/align/acceptance.ts), the [Canonical evidence ledger](../../app/dev/canonical/acceptance-ledger.ts), and [runnable check inventory](../../app/dev/canonical/automated-checks.ts) |
| Current preservation | [Development laws](../../CLAUDE.md) and the shipped Current implementation. Preserve appearance, behaviour and access during gated coexistence. |
| Historical context | [Align audit](ALIGN_LIBRARY_AUDIT.md), [decisions](DECISIONS.md), [exceptions](EXCEPTIONS.md), [Align baseline](../../app/dev/components/align/acceptance-registry.ts), [old catalogue](../reference/COMPONENT_LIBRARY_CATALOG.md) and [Liquid Glass reference](../reference/design-system/README.md) |

## Workflow

1. Read this index before UI work and identify the appearance, surface and intended scope.
2. Find the governing rule and existing implementation. Search discovery by stable ID or export, then inspect its actual source and application consumers. Check the variant, dependencies, states, appearance and approval evidence. A registered specimen or historical approval alone does not establish current acceptance.
3. Reuse the approved contract. Register shared components, reusable interaction contracts and meaningful application compositions. Ordinary semantic markup and genuinely unique composition structure may stay local. Before proposing an addition or variant, record rejected candidates and the unmet requirement.
4. Verify the actual application and matching specimen against acceptance, including applicable theme, width, account role, overlays, motion and Current round-trip. Use safe fixture adapters for specimens and authorised test data for live operational verification.
5. Register approved additions under stable IDs and record revision-scoped evidence. Include the requirement, component, variant, theme, viewport, role and durable artifact references. Use explicit reasons for N/A and founder evidence for accepted exceptions. Aggregate full matrix evidence in the linked artifact. A passing narrow check covers only its documented scope.
6. Record functional verification, current-revision visual approval, composition coverage and release readiness independently. Resolve blockers before release. Keep missing evidence outstanding.

## Sort and filter controls

Future Glass toolbar menus use the shared [collection menu controls](../../components/ui/CollectionMenus.tsx). The ghost trigger uses a leading icon, sentence-case text, an animated chevron and an active indicator when applicable. Preserve each consumer’s selection semantics, scope, counts, directions and persistence. Distinguish a known zero from unavailable counts. Segmented views, desktop filter rails, date inputs and sortable headings retain their own control contracts.

## Operational acceptance safeguards

- Give preview data a separate action and navigation adapter. Assert that fixture interactions cannot invoke a live handler.
- Preserve recoverable input through rejection. Distinguish partial success, show what changed, and identify the remaining action.
- Isolate independent read failures where practical, retain available data and expose recovery beside the affected content.
- Identify estimates as estimates and retain the agreed period and calculation.
- Every disclosure must open the collection or an authorised destination that covers its declared contents. Verify visible and total counts together.

## Conflicts and review scope

Rule clarifications in the typed source take precedence only for the named clause and appearance. Read the typography, colour, dimensions and iconography manifests under `app/dev/components/align/` alongside the shared scale and standards. A rule marked superseded is history. Where an approved older rule has a named clarification, its remaining clauses still apply. Preserve historical records, including superseded approvals. Where the resolved application differs from a governing rule, capture the evidence and seek a decision if the product intent conflicts. Route any application correction through the relevant approved page audit. This governance change authorises no production appearance or behaviour migration.

The pilot enforces discovery and evidence integrity and runs database-free browser checks on the Hub diary renderer and shared portalled control. Signed-in parity, assistive technology and visual approvals remain separate. Expand enforcement only over explicitly reconciled Future Glass surfaces.

## Decisions to revisit during page audits

- Audit popup consumers against the shared material and account-coloured standalone action variants against their actual context. Preserve the intentional Hub account-primary treatment.
- Preserve the documented Future Glass shell cutover at 1023px and generic layout breakpoint at 1024px for now. Any consolidation requires review of shell behaviour.
- Keep whole-pound summary formatting where established. Specify pence precision for each financial surface before applying a different formatter.
- Review browser focus return for portalled controls by pattern. The pilot measures dismissal and initial keyboard focus. Assess focus restoration and the locally positioned Hub row overflow in the signed-in application before any migration.
