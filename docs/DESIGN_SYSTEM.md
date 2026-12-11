# ProofPath design system

**Theme:** Midnight Cobalt, Jade, and warm Porcelain.

**Status:** Semantic foundation implemented; full legacy stylesheet migration and whole-site contrast audit remain in progress.

## Semantic tokens

The implementation lives in `src/styles/atlas-tokens.css` and is imported before the workspace styles. New and migrated UI should use semantic tokens rather than component-specific color literals.

| Token | Light intent | Use |
| --- | --- | --- |
| `--atlas-bg` | `#F6F8FC` | Page canvas |
| `--atlas-surface` | `#FFFFFF` | Cards and controls |
| `--atlas-surface-raised` | `#FBFCFE` | Raised or nested surfaces |
| `--atlas-ink` | `#14243A` | Main text and midnight navigation |
| `--atlas-muted` | `#5F6F86` | Supporting copy |
| `--atlas-line` | `#E4EAF2` | Dividers and quiet borders |
| `--atlas-primary` | `#3D5AFE` | Primary action and selection |
| `--atlas-primary-hover` | `#2D47D9` | Hover/pressed primary state |
| `--atlas-accent` | `#0F9F91` | Secondary emphasis |
| `--atlas-success` | `#16836D` | Verified and completed states |
| `--atlas-warning` | `#B9822D` | Caution and funding emphasis |
| `--atlas-danger` | `#C25252` | Destructive/error states |
| `--atlas-focus` | `#315EFB` | Keyboard focus ring |
| `--atlas-sidebar` | `#14243A` | Workspace navigation |

The older `--lime` and `--lime2` variables remain as compatibility aliases to cobalt so older shared components do not keep the original lime accent. Their names are deprecated. Do not introduce new dependencies on them.

## Dark and system themes

`html[data-theme='dark']` provides the dark palette. The `system` theme follows `prefers-color-scheme`; the workspace setting persists the selected `light`, `dark`, or `system` preference. Status colors have separate dark values. Verify text and non-text contrast after changing a token; color alone must not convey record or milestone status.

## Typography and spacing

- Display: Manrope with DM Sans fallback.
- Body: DM Sans, Inter, system UI fallback.
- Dense metadata: DM Mono.
- Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64, and 96 px (`--pp-space-*`).
- Radius scale: 8, 14, and 22 px (`--pp-radius-*`).
- Shadows use low-opacity midnight tones and should separate surfaces without replacing borders.

## Interaction and accessibility

- Use semantic buttons and links; icon-only actions need an accessible name.
- Keep a visible `:focus-visible` outline and support keyboard navigation.
- Primary buttons and active selections use cobalt; verified/completed states use jade; gold is reserved for caution/funding context.
- Respect `prefers-reduced-motion`; animation must not be necessary to understand state.
- Do not signal verification, eligibility, or progress by color alone.
- Layout acceptance widths are 360, 390, 768, 1024, 1280, and 1440 px. Whole-application browser and accessibility coverage is still outstanding; see `ULTIMATE_COMPLETION_AUDIT.md`.

## Migration boundary

The public homepage and some shared controls still use older component rules and literal colors. The compatibility alias and Journey Atlas styles provide a stable migration path, not proof that every route has converged. Audit each touched route in light, dark, and system modes and record any remaining contrast issue before calling the full redesign complete.
