# MEHMAAN CORE — UI Redesign Report

## 1. Executive summary

The six CORE sections (Neural Overview, Training Laboratory, Memory Explorer, Brain Evolution, Digital Twin, AI Governance) and Predictive Operations now share one design system: **Atelier Intelligence**. It uses the ivory and espresso brand of the Receptionist UI, its two typefaces, and dark "vault" panels for the 3D scenes.

The change is frontend only. Everything is under `front-desk/intelligence/`. No API contract, data-fetching, polling, authorization or backend code was touched. Every original control, graph, 3D view, label, and the judge rehearsal banner are still present. A 31-check browser parity script was run against the authenticated judge profile (section 16).

## 2. Original UI problems

- The dark generic dashboard styling did not resemble the Receptionist brand. It used system fonts and flat panels.
- Important numbers had the same weight as labels. Metric direction (lower or higher is better) was not stated next to MAE or F1 values.
- Planning and Governance used the same subsystem colour.
- Charts had no axes, ticks or legends. Distributions were shown as text lists.
- Provenance (recorded, synthetic, historical, simulated, mocked) was mentioned only in prose.
- Raw JSON was the only view of inference results and simulation metrics.
- The lineage and memory graphs had no node labels or selection feedback.

## 3. Receptionist design references

- `app/landing/landing.module.css`: tokens `--landing-bg #f8f9f4`, `--landing-surface #f7f6ee`, `--landing-heading #302116`, `--landing-text #575750`, `--landing-primary #3e2311`, `--landing-border #dcddd5`, mint `#a3d5bc`, teal `#58b0b0`, blue `#115e86`, deep blue `#054d7b`.
- Reception navigation states: active `#eae9e0`, hover `#f0efe7`.
- The espresso primary button, pill status chips and serif display headings.

## 4. Actual font families reused

The same files the Receptionist uses are declared again in `core.module.css` through `@font-face`:

- **Instrument Serif** (`app/landing/fonts/instrument-serif.woff2`) is used for headings and large figures, at weight 400.
- **Landing Inter** (`app/landing/fonts/inter.woff2`) is used for body text, labels and controls.

No new font files or font services were added.

## 5. Colour and typography system

Tokens are scoped to `.shell` in `core.module.css`:

- **Surfaces:** ivory paper, cream cards, and espresso for the primary action and the lead metric tile.
- **Vault:** `#0f1a1c`, for the 3D brain, memory graph and lineage.
- **Status tones:** good, warn, bad and neutral, used consistently by `Pill`, `Meter` and `Ring`.
- **Subsystem palette** (`contracts.ts`), each a distinct hue: VAANI `#2bb5a8`, MAYA `#e0798f`, Worker `#6a9fd8`, Robotics `#4c86b8`, Learning `#5fbf88`, Memory `#a58bd6`, Prediction `#e0ac45`, Planning `#d08a5c`, Governance `#c76b6b`, Simulation `#8fcfbf`.
- **Type scale:** serif display numbers use tabular numerals; Inter is used at 11.5–14px for body text and labels.

The legacy `--bg`, `--panel` and `--accent` variables are kept for any consumer that still reads them.

## 6. Frontend component architecture

New shared primitives live in `front-desk/intelligence/ui.tsx` and `ui.module.css`.

| Primitive | Purpose |
|---|---|
| `fmt`, `humanize`, `when` | en-IN number formatting, readable enum labels, and full, time or relative timestamps |
| `Num` | Per-digit roll-in. It renders only the real value and never counts through intermediate numbers. |
| `Tag` | Provenance label: live, recorded, synthetic, historical, benchmark, predicted, simulated, unavailable or mocked |
| `Pill` | Status chip whose tone comes from `statusTone()` |
| `Meter` | Zero-based bar with optional reference markers |
| `Stack` | Stacked distribution with a legend, counts and percentages |
| `Ring` | SVG gauge |
| `Fraction` | Shows a value out of a total, the sample size, and a "small sample" note when n < 10 |
| `Empty` | Honest empty state |

Each section keeps its own data hooks and handlers. Only the JSX markup and CSS modules changed.

## 7. Changes to each of the six sections

- **Shell.** Sticky top bar with breadcrumbs and a status pill. Numbered sidebar (01–06) with icons and a System card. The hero heading has an animated aurora. A cursor spotlight follows the pointer over cards. Sections rise in with a stagger when they mount.
- **Neural Overview.**
  - Metric tiles; the lead tile is espresso.
  - An Evidence pipeline card: recorded events → experiences (validated or pending) → outbox delivery, with a callout explaining that pending experiences are not the same as outbox entries.
  - A collapsible metric-provenance section.
  - A vault 3D brain with a focus card for the selected subsystem.
  - A live activity feed with timeline styling.
  - An event-volume chart with axes and a hover tooltip.
  - Subsystem bars, the experience-composition Stack and an outbox Ring.
  - Assistant activity grouped by agent.
  - The voice evaluation bench, with Fractions and sample sizes. Timing is tagged as mocked.
- **Training Laboratory.**
  - A stepper and a dataset hero showing train, validation and test splits for each task.
  - Check pills and a job timeline.
  - A dark code-editor input with a "Restore sample input" button.
  - A structured prediction result above the original raw `Prediction result` output, which is unchanged.
  - Model report scoreboard:
    - candidate, baseline and active bars on a shared zero-based axis;
    - a direction pill for each metric, and a verdict that respects the metric's direction;
    - a confusion-matrix heatmap.
- **Memory Explorer.**
  - Lifecycle KPIs and cleanup cards.
  - A vault graph with labelled nodes (labels are hidden above 28 nodes), a selection halo, and a type key with counts.
  - An inspector grouped as Identity, Review and consent, Lifecycle, Retrieval, and Recorded content.
  - The teaching flow shows four steps, followed by a diff of **Without memory → Interpreted order → Your teaching**.
- **Brain Evolution.**
  - A version-history ladder. A connector is drawn only when `previous_model_id` really links two versions.
  - A per-family metric chart with a baseline marker, a direction note and a caution when the splits differ.
  - The lineage 3D view has labels, a selection halo and a status legend.
  - The original version details, including the SHA-256, are kept.
- **Digital Twin.**
  - Scenario quick-pick buttons.
  - A replay player: Play and Pause step through the recorded room-event timeline, and the original slider is still there.
  - A room-state Stack and a status-coloured room list.
  - Headline comparison cards with direction and delta.
  - The full simulated-metrics table and the assumptions.
- **AI Governance.**
  - Eligibility rings and a scheduler block.
  - Monitoring coverage, where "No observations" is drawn differently from measured values.
  - The backtest, collapsed by default:
    - a zero-based duel chart, with a "Lower error" badge only on the measured winner;
    - the original wording kept.
  - Decision buttons are styled by consequence and keep the same disable logic.
  - Failure cards and an audit timeline.

## 8. Predictive Operations improvements

- **Room readiness:** an occupancy figure, a room strip, canonical status tiles, and plain-language insight text.
- **Predictive inventory:**
  - a verdict that is computed from the existing shortage and restock fields;
  - KPI tiles and a stock gauge with markers for expected demand and for expected demand plus reserve;
  - a 7-day chart showing recorded, censored, missing and forecast states, with a mean line and a key;
  - a source note stating that the estimate is the historical mean, not the ML model.
- **Unchanged forms:** the reconcile and shadow forms work as before. A structured shadow comparison was added.
- **Alerts:** totals, category filter chips and urgent-first ordering. The review selects are unchanged.
- **Other panels:** floor workload stacked bars, the housekeeping queue, model availability cards, the shadow predictions table, and a room readiness map with a legend.

## 9. Graph and chart improvements

- Every bar and meter starts at zero.
- Axes and ticks were added to the event volume, inventory and model metric charts.
- Legends now show counts and percentages.
- The 3D scenes gained HTML labels, selection halos, camera fit-to-bounds and re-fit on resize.
- The brain shader and particles use the brand teal and gold.
- No chart uses invented or random data. Empty series render as empty states.

## 10. Data presentation improvements

- Thousands separators use the en-IN locale.
- Enum values are shown as readable labels.
- Timestamps are relative, with the full time available on hover.
- Metric direction is stated as "↓ Lower is better" or "↑ Higher is better".
- Sample sizes appear next to every ratio.
- Raw evidence (JSON, SHA-256, correlation IDs) is still available next to the structured view.

## 11. Source provenance improvements

Each panel carries a `Tag`: recorded, synthetic, historical, benchmark, predicted, simulated, unavailable or mocked. The judge-rehearsal ribbon labels the scope as synthetic. Values the backend marks as unavailable remain unavailable; the redesign does not present them as repaired.

## 12. Responsive behavior

The layout has breakpoints at 1280, 1080, 880 and 650 px.

- At 1080 px and below, the sidebar collapses to a horizontal tab strip.
- The analytics grid reflows from 12 columns to a single column.
- The pipeline stacks vertically.

These viewports were verified: 1440×900 (screenshots), 820 px tablet and 390 px mobile, with no horizontal overflow at either of the last two (parity checks).

## 13. Accessibility

- Every original aria-label, role and label is preserved; the verifiers depend on them.
- Expandable evidence uses `aria-expanded`.
- Charts have text alternatives through their labels and legends.
- Colour is never the only signal: every status has text.
- Focus rings are visible.
- `prefers-reduced-motion` turns off the digit roll, bar growth, reveals, aurora, beacon and replay auto-advance.

## 14. Frontend dependencies added

None.

## 15. Before-and-after screenshots

Screenshots were captured locally at 1440×900 with headless Chrome against the judge profile. They are not committed, because they contain rehearsal data and are not needed in the repository.

- Before: `baseline/00–07-*.png`
- After: `after1440/00–07-*.png`
- Parity run: `after/p-*.png`. Full-page capture of the tallest pages exceeds the headless renderer’s capture limit, so those were skipped and viewport captures were used instead.

They can be regenerated with the commands in section 21.

## 16. Complete feature parity matrix

Results come from an authenticated browser run against the judge profile. The inference request is intercepted, so no model call is made.

| # | Feature / contract | Result |
|---|---|---|
| 1 | Reception sign-in → CORE | Pass |
| 2 | Judge rehearsal banner + synthetic scope text | Pass |
| 3 | `CORE metrics` tiles (Recorded events) | Pass |
| 4 | `Activity window` select, `all` default in judge mode, event volume bars | Pass |
| 5 | `Data source monitor` + "active artifacts passed loading and integrity checks" | Pass |
| 6 | Transport `Live` / `Polling` indicator | Pass |
| 7 | `canvas[data-signaled-modules]` 3D brain | Pass |
| 8 | Subsystem focus `VAANI`, `VAANI · Clear filter`, `Reset camera` | Pass |
| 9 | Activity filters, pause/resume | Pass |
| 10 | `details[data-event]` event inspection | Pass |
| 11 | Validated experience detail (`aria-expanded`) | Pass |
| 12 | Training: Judge rehearsal panel, `Simulated business days` | Pass |
| 13 | Training: single dataset combobox, `Model version`, `Model family` | Pass |
| 14 | Training: inference → `Prediction result` | Pass |
| 15 | Memory: lifecycle KPIs, `N records · Synthetic teaching scope` | Pass |
| 16 | Memory: inspector, search, teach controls | Pass |
| 17 | Evolution: `Artifact SHA-256`, filters, version select | Pass |
| 18 | Digital Twin: `Saved runs`, scenario run, `Inventory shortage results` | Pass |
| 19 | Digital Twin: room timeline slider, `Initial room state`, `Room status list` | Pass |
| 20 | Digital Twin: `Reset`, `Run comparison`, replay | Pass |
| 21 | Operations: `Predictive inventory` item select, water bottle `7 of 7 days usable` | Pass |
| 22 | Operations: alert review selects, reconcile form | Pass |
| 23 | Governance: `Synthetic historical backtest` collapsed, opens to `replayed SKU-days` | Pass |
| 24 | Governance: model decisions (not clicked), audit | Pass |
| 25 | Deep links for all sections via sidebar | Pass |
| 26 | `connected` status unique (strict mode) | Pass after fix (source rows render only when the monitor is open) |
| 27 | Hotel view / floor / room / scenario / inspect comboboxes | Pass |
| 28 | `3D rendering unavailable. Select a subsystem below.` fallback text | Kept in source |
| 29 | Only one canvas on the training page | Pass |
| 30 | Tablet 820 px: no horizontal overflow | Pass |
| 31 | Mobile 390 px: no horizontal overflow | Pass |

During testing no model was approved, activated, rejected or rolled back.

## 17. Backend protection verification

`git diff --stat` for the commit contains only:

- `front-desk/intelligence/**` (TSX, TS, CSS modules)
- `docs/brain/MEHMAAN_CORE_UI_REDESIGN_REPORT.md`

No files under `brain/`, `lib/`, `app/api/`, migrations, tooling, ROS2 or environment files were changed.

Four uncommitted teammate edits were already in the working tree before this work. They were left untouched and excluded from the commit:

- `app/core/[[...section]]/page.tsx`
- `front-desk/intelligence/CoreIndicator.tsx`
- `lib/intelligence/auth.ts`
- `.vscode/`

## 18. Data integrity verification

- Every number shown comes from the existing API responses. Derived values are simple arithmetic on those responses: percentages, deltas, and the "Lower error" winner.
- The isolated judge PostgreSQL was not cleared or reset. Its server was stopped only through the launcher's graceful shutdown (`pg_ctl stop -m fast`) when the build was restarted.
- No demonstration passwords were reset, no model files were deleted, and the rehearsal was not rerun.
- The judge profile credentials were read only by the local test script. They were never printed, captured in screenshots or committed.

## 19. Build and test results

| Command | Result |
|---|---|
| `npx tsc --noEmit` | Pass |
| `npx eslint front-desk/intelligence --max-warnings 0` | Pass (0 warnings) |
| `npm run judge:serve -- --built --rebuild` (production `next build`) | Pass (`✓ Compiled successfully`) |
| Browser parity (31 checks) | 31 / 31 pass, no page errors |
| `npm run test:pal` | Pass — 3 files, 201 tests |

## 20. Remaining issues

- **WebGL warnings.** Headless Chrome with SwiftShader logs WebGL "VALIDATE_STATUS false" and "GPU stall due to ReadPixels" warnings. They come from the software renderer: the scenes render correctly in the same run. One of the warnings comes from `ArchitecturalView` (MeshDepth), which this redesign did not change.
- **Login console errors.** The 401/404 console entries on the login page come from pre-sign-in session probes. They are backend behaviour and were left unchanged.
- **Browsers without scroll timelines.** Scroll-driven reveals use `animation-timeline: view()`. Browsers without it fall back to a time-based rise. The reveals are transform-only, so content is never hidden.

## 21. Exact commands to start the redesigned interface

```powershell
# Normal development stack
npm.cmd run dev:all
# Judge rehearsal profile (isolated data, production build)
npm.cmd run judge:serve -- --built --rebuild
```

Open http://127.0.0.1:3000/core (dev) or http://127.0.0.1:3056/core (judge) and sign in with a Reception account.

## 22. Local Git commit hash

UI redesign commit: `81bfd0f` (this hash line was added in a follow-up commit).
