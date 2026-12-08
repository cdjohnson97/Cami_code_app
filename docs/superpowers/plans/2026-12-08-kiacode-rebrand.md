# KiaCode Rebrand Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the app to KiaCode (mascot: Kia), replace the pink with a #014F86 blue palette (mascot blue with white face), and remove all text from the launch screen.

**Architecture:** Colors are CSS tokens in `src/app/globals.css` (declared 4 times: `:root`, dark media query, `html[data-theme=light]`, `html[data-theme=dark]`), plus hard-coded hex in the 3D mascot, confetti, PWA icons/manifest and viewport. Names are plain strings. No new module.

**Tech Stack:** Next.js 16, Tailwind v4 tokens, Framer Motion, three.js (R3F).

**Spec:** `docs/superpowers/specs/2026-12-08-kiacode-rebrand-design.md`

## Global Constraints

- Accent: light `#014F86` / hover `#013A63` / soft `#DCEAF6` / ink `#FFFFFF`; dark `#5AA8E0` / `#7DBCEB` / `#13304A` / `#04121F`.
- Backgrounds: light `--bg #F4F7FB`, `--paper #FFFFFF`; dark `--bg #0F1622`, `--paper #172131`.
- Part 4 (IA) moves to cyan (light `#0E7C93` / soft `#D6F1F5`; dark `#4FD1E5` / soft `#0F2E35`).
- Success / warn / error colors unchanged.
- App name "KiaCode", mascot name "Kia". Internal ids unchanged: `cami_state_v1`, `cami_splash_shown`, `cami_install_banner_dismissed`, `cami-swal-*`, `__camiInstallPrompt`, `cami-pwa-change`, `CAMI_CLOUD_ENABLED`, DB `cami`, SW cache prefix `cami-`.
- `algoEngineCore.js` is not touched.

## Review Focus

- Forced theme (Réglages → Clair / Sombre) uses `html[data-theme=…]`, not `:root`: both blocks must get the new palette, or forcing a theme brings the pink back.
- Dark theme contrast: accent text on `--paper` and `--accent-ink` on `--accent` must stay readable (≥ 4.5:1).
- Final AI project exercises: renaming `Assistant("CaMI")` must keep every solution passing and every starter failing.
- Existing users: local progress must survive (storage key unchanged), and the installed PWA picks up the new name/icons after the new service worker.
- No leftover pink: grep for the old hex values must come back empty outside `algoEngineCore.js`.

---

### Task 1: Blue palette

**Files:**
- Modify: `src/app/globals.css` (4 token blocks + `--editor-kw` + `--m-*`), `src/app/layout.tsx` (viewport `themeColor`), `src/app/manifest.ts` (`background_color`, `theme_color`), `src/components/Confetti.tsx` (`COLORS`)

- [ ] **Step 1:** Run the leftover check (fails now): `grep -rniE "C13D63|A82F52|F5DCE3|F0759A|F491AF|3A2130|F2A6C6|F3EFE7|FDFBF6|EBE4D6" src` → expected: matches.
- [ ] **Step 2:** Replace the tokens per Global Constraints in all 4 blocks; neutral inks shift to a blue-grey (light ink `#10233A`, ink-soft `#4A5B70`, ink-faint `#7D8CA0`, sidebar `#E9EFF6`; dark ink `#EAF1F8`, ink-soft `#A9B8CB`, ink-faint `#6F8099`, sidebar `#0C121C`); `--editor-kw` light/dark `#8CC8F5`; editor background in navy (`#0E1A2B` / `#0A121E`). Viewport/manifest colors = the new `--bg`. Confetti: blues + white + existing green/amber.
- [ ] **Step 3:** Re-run the check from Step 1 → expected: no match.
- [ ] **Step 4:** `npx tsc --noEmit` → no error. Commit `feat(theme): palette bleue #014F86`.

### Task 2: Kia mascot in blue and white + icons

**Files:**
- Modify: `src/components/mascot3d/Mascot3D.tsx` (`LIGHT`, `DARK` palettes, fill light `#FFD1E0`), `src/components/Mascot.tsx` (SVG uses `--m-*`; check hard-coded pink), `src/components/PartIllustration.tsx` (mini mascots), `public/icons/*.svg`
- Regenerate: `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `src/app/icon.png`, `src/app/apple-icon.png`

- [ ] **Step 1:** 3D palette — LIGHT `body #014F86`, `bodyShade #013A63`, `eye #FFFFFF`, `pupil #0B2540`, `accent #7CC4F2`, `cheek #BFE0F7`; DARK `body #5AA8E0`, `bodyShade #2D7DB8`, `pupil #0B2540`, `accent #BFE0F7`, `cheek #DCEAF6`. Face/visor parts white (mascot A). Fill light `#D6EBFF`.
- [ ] **Step 2:** Icons SVG: same colors, label text `KiaCode` → regenerate PNGs at their current sizes.
- [ ] **Step 3:** Browser check: home page (3D, light + dark), a small SVG mascot (sidebar/map), favicon. Commit `feat(mascotte): Kia en bleu et blanc, icônes`.

### Task 3: Launch screen without text

**Files:** Modify `src/components/SplashScreen.tsx`, `src/components/ClientApp.tsx`

- [ ] **Step 1:** Remove the `LETTERS` wordmark and the slogan `<motion.p>`; keep mascot + progress bar, `role="status"` and `aria-label="Chargement de KiaCode"` (screen readers still get the name).
- [ ] **Step 2:** `ClientApp` loading fallback: empty full-screen div with `--bg` background (no "CaMI…").
- [ ] **Step 3:** Browser: clear `sessionStorage`, reload → only Kia + bar, no text. Commit `feat(lancement): écran sans texte`.

### Task 4: Rename CaMI → KiaCode / Kia

**Files:** every visible string found by `grep -rn "CaMI" src` (layout, manifest, routes, Sidebar, HomePage, login, admin/ui, not-found, InstallCard/Banner, Certificate, progress badges, Journey map, ExerciseCard, ChapterTravelOverlay, FeaturesSection, swal titles…) and `src/lib/curriculum.ts`.

- [ ] **Step 1:** Rule: the **app** → "KiaCode" (titles, metadata, logo, certificate, badges "parcours KiaCode", install texts); the **character** → "Kia" (story, teasers, "Kia t'accompagne", illustrations, mascot comments). Sidebar/home wordmark: "Kia" + "Code" in accent, replacing "Ca" + "MI".
- [ ] **Step 2:** In `curriculum.ts`, `Assistant("CaMI")` → `Assistant("Kia")` everywhere (instr, starter, solution, alternatives, checkers).
- [ ] **Step 3:** Exercise check script (throwaway, scratchpad): for every exercise of chapter `ia-projet`, run the solution → checker passes; run the starter → checker fails. Expected: all pass/fail as stated.
- [ ] **Step 4:** `grep -rn "CaMI" src` → only internal comments allowed, ideally none. Commit `feat: renomme l'app en KiaCode et la mascotte en Kia`.

### Task 5: Docs and full verification

- [ ] **Step 1:** README, DEPLOY.md, CLAUDE.md: app name, palette note in CLAUDE.md (tokens declared in 4 blocks), internal ids deliberately kept.
- [ ] **Step 2:** `npx tsc --noEmit`, `npx eslint .` (0 error), `npm run build` → all green.
- [ ] **Step 3:** Browser: launch, home, map, chapter, chapter travel (3D), Réglages forced light and forced dark, /login, manifest name. Commit `docs: KiaCode`.
