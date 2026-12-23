# AGENTS.md — 《下一趟》

Mobile-first, offline-capable snowboarding self-learning PWA (full 5-stage, 24-lesson release `v1.0.0`: `A1`–`A4`, `B1`–`B4`, `C1`–`C5`, `D1`–`D5`, `E1`–`E6`).

## Architecture Map
- `src/styles/` — Modular CSS imported in cascade order via `src/styles/index.css` (`tokens`, `base`, `primitives`, `layout`, `home`, `lesson`, `snow-card`, `log`, `explainer`).
- `src/hooks/` — Cohesive hooks (`useHashRoute` with pure `parseHash`/`buildHash`, `useOfflineState`, `useLessonPack`, `useExplainerAudio`, `useReducedMotion`).
- `src/pages/` — 4 top-level views: `HomePage`, `LessonPage`, `SnowCardPage`, `LogPage`.
- `src/components/` — Reusable UI, `SlopeDiagram`, `ExplainerModal` + `ExplainerHud`, `DataManagementPanel`, and native `<dialog>` modals wrapped in `AppDialog`.
- `src/engine/` — Pure domain logic: `recommender.ts`, `search.ts`, `storage.ts`, `offline.ts`, `trackGeometry.ts`.
- `src/data/` — 24 lesson definitions (`src/data/lessons/*.ts`), `directory.ts`, `textbooks.ts`, generated `catalog.generated.ts`.
- `scripts/` — `build-lessons.ts`, `generate-audio.mjs` (Fish Audio `s3-pro-free` / voice `Adrian`), `audit-bundle.mjs`.
- `public/lessons/` & `public/audio/` — Prebuilt JSON packs (24) and 96 MP3 narration clips (never precached in `shell-manifest.json`).
- `tests/` — Vitest unit tests (`*.test.ts`, Node env) and React DOM tests (`tests/ui.test.tsx`, `jsdom` env).

## Commands
- `npm run check` — `build:lessons` + `tsc -b --noEmit` + `oxlint` + `vitest run`
- `npm run build` — `build:lessons` + `tsc -b` + `vite build`
- `npm run audit:bundle` — Verify `dist/` has zero leaks (no `.mp4`/`.pdf`/video frames/local paths/keys; no `/audio/` or `/lessons/` in `shell-manifest.json`; all 24 lessons and 96 clips present)
- `npm run build:audio` — Incrementally synthesize missing Fish Audio MP3 clips (cached by content hash; only regenerates changed segments)

## Non-Negotiable Invariants
1. **All 24 lessons published** (`A1`–`A4`, `B1`–`B4`, `C1`–`C5`, `D1`–`D5`, `E1`–`E6`). Stage A & B use `preview_and_coach`; `E5` and `E6` display mandatory `coachNotice`; `E6` declares standalone switch prerequisites (never reuses regular-stance self-assessment).
2. **Global safety pause** triggered by `unsafe` review logs cannot be bypassed by switching lessons, reloading, or going offline. Recovery requires 3 explicit checkboxes.
3. **Snow Card readability & touch targets**: `.snow-field-body` and `.snow-pause-box` must stay `>= 18px` on all viewports (including `320px`); primary controls `>= 48×48px`; zero horizontal scroll `320px–430px`.
4. **Offline contract**: `shell-manifest.json` must NOT precache `/lessons/*.json` or `/audio/*`. `estimateLessonSave` keeps `includes` containing `离线讲解语音` and `excludes` containing `PDF`.
5. **Mandatory disclosures**: Adult groomed-run boundary, non-certification/non-CASI-standard note, `D2` `cueDistinctionNote`, CASI page citations, Fish Audio `voiceCredit`, `SnowCardPage` 4 core fields + `ALPINE_CODE_URL`, `SlopeDiagram` `.diagram-alt`.
6. **Code hygiene**: TypeScript uses `verbatimModuleSyntax`, `erasableSyntaxOnly`, `allowImportingTsExtensions` (always include `.ts`/`.tsx` extensions and `import type`). Keep `AppDialog` mounted when `open` transitions `true -> false`. Keep `dirLabelRef` in `ExplainerHud` empty.

## Stable DOM State Contract (AX)
Existing element `id`s are preserved for compatibility. Automated checks should prefer these language-agnostic attributes:
- `<main id="main-content">`: `data-route`, `data-lesson`, `data-online`, `data-paused`
- `<header class="site-header">`: `data-online`, `data-paused`
- `#page-home`: `data-has-logs`, `data-paused`, `data-query-state` (`idle` | `matched` | `unknown`)
- `#home-directory-section`: `data-stage-filter` (`ALL` | `A` | `B` | `C` | `D` | `E`)
- `#stage-filter-{ALL|A|B|C|D|E}`: stage filter chips
- `#lesson-card-{id}`: `data-lesson-id`, `data-offline-saved`
- `#page-learn`: `data-lesson`, `data-source`, `data-offline-saved`, `data-coach-only`, `data-paused`
- `.map-card`: `data-lesson`, `data-phase`, `data-playing`
- `#page-snow`: `data-lesson`, `data-mode` (`standard` | `coach-only` | `paused` | `withdrawn` | `loading` | `unavailable`), `data-offline-saved`, `data-terrain-changed`
- `#page-log`: `data-log-count`, `data-paused`
- `#explainer-stage`: `data-lesson`, `data-segment`, `data-edge`, `data-playing`, `data-tts`, `data-slow`
