# CompHub Classic Apple Productivity UI, Icon & Splash Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign CompHub's Web UI, Android APK shell chrome, App Icon, and Launch Splash Screen into an authentic Classic Apple Productivity aesthetic (iOS 18 / macOS Sequoia Reminders, Calendar, and System Settings) while preserving all features, data contracts, user backup compatibility, and the newly crafted Honors Wall.

**Architecture:** Anchor the redesign in a strict 3-tier solid surface system (`#F2F2F7`/`#000000` canvas → `#FFFFFF`/`#1C1C1E` primary cards → `#F2F2F7`/`#2C2C2E` inset blocks) with Apple Vibrancy restricted strictly to sticky header and mobile Tab Bar chrome, and 4 macOS-style System Accent presets mapped onto the existing persisted `UiThemePreset` keys. Reproducible Pillow rendering produces razor-sharp Apple-style vector/raster icons and splash screens across Web, PWA, and all Android density buckets.

**Tech Stack:** React 18, TypeScript, Tailwind CSS 3, Vite 6, Vitest 3, Capacitor 8 (Android), Python 3 + Pillow (brand asset generator).

**Spec:** `docs/superpowers/specs/2026-12-24-apple-productivity-ui-design.md`

## Global Constraints

- Follow Apple HIG (iOS 18 / macOS Sequoia): flat grouped canvas (`#F2F2F7` light, `#000000` dark), opaque content cards (`#FFFFFF` light, `#1C1C1E` dark), hairline borders (`rgba(60,60,67,0.12)` light, `rgba(84,84,88,0.45)` dark), Vibrancy blur **only** on sticky navigation bar and mobile Tab Bar.
- Zero AI-slop regressions: no radial aurora background blobs, no dot-grid wallpaper, no `backdrop-filter` on content cards/panels, no multi-stop gradient buttons or glowing colored shadows, no gradient mobile tab fills.
- Strict 3-tier surface rule: never nest a Tier 1 surface (`#FFFFFF` / `#1C1C1E`) inside another Tier 1 surface; unbox outer card-list wrappers onto Tier 0 canvas and give card-hosting modals/sheets a Tier 0 grouped scroll canvas.
- Preserve persisted schema & backup compatibility: `UiThemePreset = 'axolotl' | 'glacier' | 'obsidian' | 'minimal'` and `GlassIntensity = 'clear' | 'frosted' | 'solid'` stay unchanged in `types/contract.ts`, `hooks/useLocalState.ts`, and `services/userStateValidation.ts`.
- All filled brand buttons/badges with `#FFFFFF` text use `--brand-600` (`bg-brand-600` or `.glass-btn-primary`) and pass WCAG AA (≥ 4.5:1) in both Light and Dark modes across all 4 accent presets.
- Preserve `HonorsWallSection.tsx`, `HonorOrnaments.tsx`, and `awardPoster.ts` visual design untouched; preserve all 4 external Android download URLs and share copy in `LandingCover.tsx`.
- Respect `prefers-reduced-motion`, ≥ 44px touch targets on mobile interactive controls, and `tabular-nums` on counts/dates.

## Review Focus

1. **Legacy appearance backup & storage compatibility:** Returning users with saved `{ preset: 'axolotl', glass: 'frosted' }` or legacy backup JSON load cleanly and receive Apple System Blue default styling without migration errors (pinned in Task 2 test).
2. **Dark-mode WCAG AA contrast on all 4 presets (especially `minimal` Graphite & `glacier` Teal):** Every preset's `--brand-600` against `#FFFFFF` meets ≥ 4.5:1 in both Light and Dark modes and stays visually distinct from `#1C1C1E` dark cards (pinned in Task 2 test).
3. **No card-blur / aurora-blob / `#23664D` regressions:** CSS rules never put `backdrop-filter` on `.glass-card`/`.glass-panel` or gradients on `.axolotl-bg`, and active shell configs contain zero legacy `#23664D` or `#F6F7F4` values (pinned in Task 1 & Task 2 tests).
4. **Android icon & splash pixel-contract integrity:** All 15 `mipmap-*/ic_launcher*.png` and 11 `drawable*/splash.png` files exist with exact expected dimensions, modes, adaptive safe-zone margins, and `#F2F2F7` splash background (pinned in Task 1 verification).
5. **No Tier-1-in-Tier-1 collapse & Honors Wall preservation across Light/Dark desktop/mobile views:** Visual browser check verifies every tab, modal, and Honors Wall in 1440px and 390px viewports in both Light and Dark modes (pinned in Task 7).

---

### Task 1: Apple Brand Assets (Icon & Launch Splash) and Native/PWA Shell Chrome

**Files:**
- Create: `scripts/generate-brand-assets.py`
- Modify: `comp-web/web/public/favicon.svg`
- Create: `comp-web/web/public/apple-touch-icon.png`, `comp-web/web/public/icon-512.png`
- Modify: `comp-web/web/public/manifest.webmanifest`
- Modify: `comp-web/web/index.html`
- Modify: `comp-web/web/capacitor.config.ts`
- Modify: `comp-web/web/src/services/nativeBridge.ts:170-178`
- Modify: `comp-web/web/android/app/src/main/res/values/colors.xml`
- Modify: `comp-web/web/android/app/src/main/res/values/ic_launcher_background.xml`
- Modify: all 15 `comp-web/web/android/app/src/main/res/mipmap-*/ic_launcher*.png` and all 11 `comp-web/web/android/app/src/main/res/drawable*/splash.png`

**Interfaces:**
- Produces: Reproducible CLI `python scripts/generate-brand-assets.py` (generates assets) and `python scripts/generate-brand-assets.py --verify` (asserts exact dimensions, modes, splash corner background `#F2F2F7`, and icon safe-zone bounds).

- [ ] **Step 1: Write `scripts/generate-brand-assets.py` with `--verify` check mode first**

Implement asset manifest constants matching every existing file's exact dimensions (`mipmap-mdpi` 48/108 through `mipmap-xxxhdpi` 144/432, all 11 `drawable*/splash.png` sizes from 480×320 to 1920×1280, plus `public/apple-touch-icon.png` 180×180 and `public/icon-512.png` 512×512). Include `--verify` mode that opens every generated PNG and asserts exact `(width, height)`, color mode (`RGBA` for icons, `RGB` for splash), splash background pixel equals `#F2F2F7`, adaptive foreground keeps transparent padding outside the 66% safe zone, and active shell config files contain zero `#23664D` or `#F6F7F4`.

Design the 4× supersampled Apple icon renderer:
- Apple System Blue vertical optical gradient `#0A84FF` (top) → `#0062D6` (bottom) inside an Apple continuous squircle (for legacy/web/splash icons) and full-bleed transparent foreground emblem (for adaptive `ic_launcher_foreground.png` over `#0071E3` background).
- Centered crisp white sculpted calendar card with soft subtle shadow, two minimal binding clips, clean header strip, and a 3×2 dot grid with one highlighted Apple System Red (`#FF3B30`) deadline dot.
- Splash screen renderer: pure flat `#F2F2F7` canvas, centered squircle icon with subtle natural ambient shadow, clean `CompHub` wordmark (`#1D1D1F`) and subtle `高校竞赛日历` subtitle (`#8E8E93`) rendered using installed system font (`Microsoft YaHei` / `PingFang` / `NotoSansSC-VF.ttf` fallback in `promo-video/assets/fonts/` or clean vector/Pillow typography) with generous whitespace.

- [ ] **Step 2: Run `--verify` before generating to confirm failure on legacy assets**

Run: `python scripts/generate-brand-assets.py --verify`
Expected: FAIL (missing `apple-touch-icon.png`/`icon-512.png`, legacy splash color `#F6F7F4`, legacy `#23664D` in configs).

- [ ] **Step 3: Update vector `favicon.svg` and shell chrome configs**

Update:
- `comp-web/web/public/favicon.svg`: matching Apple System Blue (`#0A84FF` → `#0062D6`) squircle + crisp white calendar card + `#FF3B30` highlighted date dot.
- `comp-web/web/public/manifest.webmanifest`: `background_color: "#F2F2F7"`, `theme_color: "#0071E3"`, register both `./favicon.svg` and `./icon-512.png`.
- `comp-web/web/index.html`: `<meta name="theme-color" content="#F2F2F7" />` and `<link rel="apple-touch-icon" href="./apple-touch-icon.png" />`.
- `comp-web/web/capacitor.config.ts`: `android.backgroundColor: '#F2F2F7'`, `LocalNotifications.iconColor: '#0071E3'`.
- `comp-web/web/src/services/nativeBridge.ts`: `toolbarColor: '#0071E3'`.
- `comp-web/web/android/app/src/main/res/values/colors.xml`: `colorPrimary` `#0071E3`, `colorPrimaryDark` `#005BB5`, `colorAccent` `#007AFF`.
- `comp-web/web/android/app/src/main/res/values/ic_launcher_background.xml`: `#0071E3`.

- [ ] **Step 4: Generate all Web/PWA/Android PNG icons & splash screens and run `--verify`**

Run: `python scripts/generate-brand-assets.py && python scripts/generate-brand-assets.py --verify`
Expected: PASS (all 28 PNGs + `favicon.svg` + shell configs verified with 0 errors).

- [ ] **Step 5: Visually inspect generated `icon-512.png`, `ic_launcher_foreground.png`, and portrait/landscape `splash.png`**

Use `read_file` on `comp-web/web/public/icon-512.png` and `comp-web/web/android/app/src/main/res/drawable-port-xhdpi/splash.png` (only 2 images, well under session token budget) to verify edges, typography centering, and Apple polish; tune generator if anything looks off.

- [ ] **Step 6: Commit Task 1**

```bash
git add scripts/generate-brand-assets.py comp-web/web/public/favicon.svg comp-web/web/public/apple-touch-icon.png comp-web/web/public/icon-512.png comp-web/web/public/manifest.webmanifest comp-web/web/index.html comp-web/web/capacitor.config.ts comp-web/web/src/services/nativeBridge.ts comp-web/web/android/app/src/main/res/
git commit -m "feat(ui): redesign Apple-style app icon, splash screen, and shell chrome"
```

---

### Task 2: Apple HIG Core Design System Tokens (`index.css`, `tailwind.config.js`, `taxonomy.ts`, `App.tsx`)

**Files:**
- Create: `comp-web/web/src/services/__tests__/appleThemeTokens.test.ts`
- Modify: `comp-web/web/src/index.css`
- Modify: `comp-web/web/tailwind.config.js`
- Modify: `comp-web/web/src/constants/taxonomy.ts`
- Modify: `comp-web/web/src/App.tsx:118-126`

**Interfaces:**
- Produces: CSS custom properties `--theme-canvas-bg`, `--surface-card`, `--surface-sub`, `--surface-separator`, `--brand-50..900`, `--nav-bg`, `--nav-blur`; component classes `.axolotl-bg`, `.glass-panel`, `.glass-card`, `.glass-card-hover`, `.glass-sub`, `.glass-nav`, `.glass-modal`, `.glass-input`, `.glass-pill-btn`, `.glass-btn-primary`, `.brand-logo-badge`, `.apple-segmented`, `.apple-segmented-item`, `.apple-sheet-body`.

- [ ] **Step 1: Write failing theme-token & contrast contract test**

Create `comp-web/web/src/services/__tests__/appleThemeTokens.test.ts` that reads `src/index.css` and checks:
1. All 4 presets (`:root` / `axolotl`, `glacier`, `obsidian`, `minimal`) in both Light and Dark modes define `--brand-600` with WCAG AA contrast ratio `>= 4.5` against `#FFFFFF` (and in Dark mode, luminance contrast against `#1C1C1E` card surface `>= 2.5` so buttons never blend into dark cards).
2. `.axolotl-bg` rule contains no `radial-gradient` or `linear-gradient`.
3. `.glass-panel`, `.glass-card`, and `.glass-sub` rules contain no `backdrop-filter`.
4. `.glass-nav` contains `backdrop-filter` and `saturate(`.
5. `.glass-btn-primary` contains no `linear-gradient` and no `var(--brand-btn-shadow)` colored glow.
6. `validateUserStatePayload` / `recoverStoredValue('comphub:appearance:v1', ...)` still accepts `{ preset: 'axolotl', glass: 'frosted' }` and all 4 legacy preset keys cleanly.

- [ ] **Step 2: Run the new test to verify it fails against the old glassmorphism CSS**

Run: `npm run test -- src/services/__tests__/appleThemeTokens.test.ts` (cwd `comp-web/web`)
Expected: FAIL on `.axolotl-bg` gradients, `.glass-card` backdrop-filter, `.glass-btn-primary` gradient, and contrast checks.

- [ ] **Step 3: Implement Apple HIG design tokens in `index.css`, `tailwind.config.js`, `taxonomy.ts`, and `App.tsx`**

1. **`comp-web/web/src/index.css`**:
   - Define `:root` (default `axolotl` = Apple System Blue: `--brand-50: 239 246 255`, `--brand-100: 219 234 254`, `--brand-200: 191 219 254`, `--brand-300: 147 197 253`, `--brand-400: 64 156 255`, `--brand-500: 0 122 255`, `--brand-600: 0 113 227`, `--brand-700: 0 94 191`, `--brand-800: 0 74 153`, `--brand-900: 0 53 112`) and `.dark` overrides (`--theme-canvas-bg: #000000`, `--surface-card: #1C1C1E`, `--surface-sub: #2C2C2E`, `--surface-separator: rgba(84, 84, 88, 0.45)`, `--brand-400: 64 156 255`, `--brand-500: 10 132 255`, `--brand-600: 0 113 227`).
   - Define `[data-theme-preset='glacier']` (System Teal: `--brand-600: 13 128 120` light / `14 133 125` dark, `--brand-400: 50 197 186` dark), `[data-theme-preset='obsidian']` (System Indigo: `--brand-600: 88 86 214` light / `94 92 230` dark, `--brand-400: 142 140 240` dark), and `[data-theme-preset='minimal']` (Graphite: `--brand-600: 58 58 60` light / `99 99 102` dark, `--brand-400: 174 174 178` dark). All 4 presets keep `--theme-canvas-bg: #F2F2F7` (light) / `#000000` (dark).
   - Define `[data-glass='solid' | 'frosted' | 'clear']` controlling ONLY `--nav-bg` and `--nav-blur` (`solid`: 96% opaque / 8px; `frosted` default: 84% / 20px; `clear`: 74% / 24px).
   - Redefine `.axolotl-bg`, `.glass-panel`, `.glass-card`, `.glass-card-hover`, `.glass-sub`, `.glass-nav`, `.glass-modal`, `.glass-input`, `.glass-pill-btn`, `.glass-btn-primary`, `.brand-logo-badge`, plus new `.apple-segmented`, `.apple-segmented-item`, and `.apple-sheet-body` (`bg-[#F2F2F7] dark:bg-[#111113]`).
   - Add `@media (prefers-reduced-motion: reduce)` rule disabling non-essential transitions.
2. **`comp-web/web/tailwind.config.js`**:
   - Update `canvas` colors to `#F2F2F7`, `#E5E5EA`, `#000000`, `#1C1C1E`, `#2C2C2E`.
   - Update `fontFamily.sans` to lead with `-apple-system`, `BlinkMacSystemFont`, `"SF Pro Text"`, `"SF Pro Display"`, `"PingFang SC"`, `"Hiragino Sans GB"`, `"Microsoft YaHei"`, `system-ui`, `sans-serif`.
   - Replace glow shadows with restrained Apple ambient shadows.
3. **`comp-web/web/src/constants/taxonomy.ts`**:
   - Refine `TIER_MAP` and `STATUS_MAP` badge classes to low-noise Apple tinted surfaces without heavy solid borders (`bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300`, Apple System Green `#34C759`/`#30D158`, neutral grays).
4. **`comp-web/web/src/App.tsx`**:
   - Update `THEME_META_COLOR` so all 4 presets use `{ light: '#F2F2F7', dark: '#000000' }`.

- [ ] **Step 4: Run tests and typecheck**

Run: `npm run test && npm run typecheck` (cwd `comp-web/web`)
Expected: PASS (16 test files including `appleThemeTokens.test.ts` pass, 0 TS errors).

- [ ] **Step 5: Commit Task 2**

```bash
git add comp-web/web/src/index.css comp-web/web/tailwind.config.js comp-web/web/src/constants/taxonomy.ts comp-web/web/src/App.tsx comp-web/web/src/services/__tests__/appleThemeTokens.test.ts
git commit -m "feat(ui): establish Apple HIG semantic tokens and contrast-safe accent presets"
```

---

### Task 3: Global Chrome — Apple Navigation Bar, iOS Tab Bar, Floating Controls & Modals

**Files:**
- Modify: `comp-web/web/src/components/Header.tsx`
- Modify: `comp-web/web/src/components/ScrollToTopButton.tsx`
- Modify: `comp-web/web/src/components/Toast.tsx`
- Modify: `comp-web/web/src/components/AnnouncementBar.tsx`
- Modify: `comp-web/web/src/components/Modals.tsx`
- Modify: `comp-web/web/src/components/AiSummaryModal.tsx`
- Modify: `comp-web/web/src/components/CompetitionDetailModal.tsx`

**Interfaces:**
- Consumes: `.glass-nav`, `.apple-segmented`, `.apple-segmented-item`, `.glass-modal`, `.apple-sheet-body`, `.glass-btn-primary`, `.glass-pill-btn`, `.glass-input`, `.brand-logo-badge` from Task 2.

- [ ] **Step 1: Refactor `Header.tsx` into authentic Apple Sticky Nav + iOS Flush Bottom Tab Bar**

- Desktop sticky bar (`h-14`): clean brand icon (`.brand-logo-badge`) + `CompHub` wordmark (subdued subtitle, remove loud bordered badge pill); desktop `<nav>` uses `.apple-segmented` with crisp elevated active thumb; search input uses Apple tinted search field; cover button icon switches from `#FF5A36` to neutral/accent; subscribe button uses `.glass-btn-primary`.
- Mobile bottom `<nav>`: flush bottom (remove `rounded-t-2xl`), top `1px` hairline border, `.glass-nav` Vibrancy; remove `bg-gradient-to-b from-brand-500/20` active box — active item uses crisp `text-brand-600 dark:text-brand-400`, inactive uses `text-[#8E8E93]`, badge uses `bg-brand-600 text-white`, touch height ≥ 44px.

- [ ] **Step 2: Refine `ScrollToTopButton.tsx` and `Toast.tsx`**

- `ScrollToTopButton.tsx`: crisp circular (`rounded-full`) solid Tier 1 button with hairline border and subtle ambient shadow (`shadow-md`), clean hover/press feedback.
- `Toast.tsx`: compact Apple HUD capsule (`bg-[#1D1D1F]/92 text-white dark:bg-[#F5F5F7]/95 dark:text-[#1D1D1F]`, subtle shadow, crisp border).

- [ ] **Step 3: Refactor `AnnouncementBar.tsx`, `Modals.tsx`, `AiSummaryModal.tsx`, and `CompetitionDetailModal.tsx`**

- `AnnouncementBar.tsx`: solid Tier 1 card with restrained semantic dot/icon, `bg-brand-600 text-white` badge (no `bg-brand-500 text-white`, no tinted glass shadow); `AnnouncementModal` uses `rounded-2xl` `.glass-modal` with `bg-black/40` backdrop.
- `Modals.tsx` & `AiSummaryModal.tsx`: clean `rounded-2xl` `.glass-modal`, `bg-black/40` backdrop, crisp hairline dividers (`border-black/[0.08] dark:border-white/[0.1]`), unified neutral typography.
- `CompetitionDetailModal.tsx`: `rounded-t-[20px] sm:rounded-2xl` `.glass-modal`, mobile sheet grabber handle (`h-1 w-9 rounded-full bg-black/15 dark:bg-white/20`), Tier 1 header/footer + `.apple-sheet-body` grouped scroll canvas so inner `.glass-card` blocks sit cleanly on Tier 0 canvas without white-on-white collapse.

- [ ] **Step 4: Run tests and typecheck**

Run: `npm run test && npm run typecheck` (cwd `comp-web/web`)
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```bash
git add comp-web/web/src/components/Header.tsx comp-web/web/src/components/ScrollToTopButton.tsx comp-web/web/src/components/Toast.tsx comp-web/web/src/components/AnnouncementBar.tsx comp-web/web/src/components/Modals.tsx comp-web/web/src/components/AiSummaryModal.tsx comp-web/web/src/components/CompetitionDetailModal.tsx
git commit -m "feat(ui): redesign navigation, iOS tab bar, and Apple modal sheets"
```

---

### Task 4: Overview Home — Reminders KPIs, Daily Brief, Urgent Strip, Dual-Match, FilterBar & CompetitionCard

**Files:**
- Modify: `comp-web/web/src/App.tsx:740-920, 1170-1210`
- Modify: `comp-web/web/src/components/DailyBriefCard.tsx`
- Modify: `comp-web/web/src/components/UrgentStrip.tsx`
- Modify: `comp-web/web/src/components/DualMatchSection.tsx`
- Modify: `comp-web/web/src/components/FilterBar.tsx`
- Modify: `comp-web/web/src/components/CompetitionCard.tsx`

**Interfaces:**
- Consumes: 3-tier surface tokens, `.apple-segmented`, `.glass-card`, `.glass-sub`, `.glass-btn-primary`, `.glass-pill-btn` from Task 2.

- [ ] **Step 1: Refine `App.tsx` overview shell & Reminders-style `KpiTile`**

- `KpiTile`: iOS Reminders summary tile layout — solid Tier 1 card (`rounded-2xl`), clean solid circular icon badge (Apple System Blue / Green / Orange / Graphite with white icon, zero glass blur/borders), crisp `tabular-nums` bold value (`text-2xl font-bold tracking-tight`) + muted label/subtitle.
- Update new-items banner, fallback banner, empty state (`rounded-2xl`), and footer divider (`border-black/[0.08] dark:border-white/[0.1]`).

- [ ] **Step 2: Refine `DailyBriefCard.tsx` and `UrgentStrip.tsx`**

- `DailyBriefCard.tsx`: crisp Tier 1 bar with neutral `.glass-sub` metric chips + semantic status dot (System Red dot/number only when `deadline7d > 0`, System Green dot for ongoing, System Blue for new, System Orange for tracked).
- `UrgentStrip.tsx`: remove `bg-gradient-to-r from-rose-500/10 via-pink-500/5` entirely; render clean Tier 1 `.glass-panel` container with restrained System Red dot/count pill + horizontally scrollable **Tier 2** (`bg-[#F2F2F7] dark:bg-[#2C2C2E]`) compact cards with crisp title & subtle hairline footer.

- [ ] **Step 3: Unbox `DualMatchSection.tsx` onto Tier 0 canvas**

- Remove the outer `.glass-panel` box and `from-brand-500/15 via-white/55 to-sky-500/10` gradient + glowing icon box.
- Render an Apple Grouped Section directly on Tier 0 canvas: clean section header row (restrained icon, `text-[17px] font-semibold tracking-tight` title, `bg-brand-600 text-white` count pill, subtitle, expand/collapse pill button) followed by 2-column Tier 1 `.glass-card` grid with clean primary/secondary actions and hairline footer separator.

- [ ] **Step 4: Refactor `FilterBar.tsx` and `CompetitionCard.tsx`**

- `FilterBar.tsx`: Tier 1 grouped filter card; tier and category chips use clean flat Apple pills (unselected `bg-black/[0.045] dark:bg-white/[0.08]`, selected `bg-brand-600 text-white` or high-contrast `#1D1D1F`/`#F5F5F7`); source filter uses `.apple-segmented`; hairline horizontal divider (`border-black/[0.06] dark:border-white/[0.08]`).
- `CompetitionCard.tsx`: calm Tier 1 card (`rounded-2xl`), low-noise top badges (soft tinted tier/whitelist pill, clean dot+text status), prominent `15px font-semibold tracking-[-0.01em]` title, Tier 2 `.glass-sub` inset date box (no border noise), crisp hairline footer with Apple-style text/icon buttons; update hover/filled brand button to `bg-brand-600 text-white`.

- [ ] **Step 5: Run tests and typecheck**

Run: `npm run test && npm run typecheck` (cwd `comp-web/web`)
Expected: PASS.

- [ ] **Step 6: Commit Task 4**

```bash
git add comp-web/web/src/App.tsx comp-web/web/src/components/DailyBriefCard.tsx comp-web/web/src/components/UrgentStrip.tsx comp-web/web/src/components/DualMatchSection.tsx comp-web/web/src/components/FilterBar.tsx comp-web/web/src/components/CompetitionCard.tsx
git commit -m "feat(ui): redesign overview home, dual-match, filters, and competition cards in Apple style"
```

---

### Task 5: Web Landing Cover (`LandingCover.tsx`) — Apple Product Page Redesign

**Files:**
- Modify: `comp-web/web/src/components/LandingCover.tsx`

**Interfaces:**
- Consumes: `.glass-nav`, `.glass-card`, `.glass-btn-primary`, `.glass-pill-btn`, `.brand-logo-badge` from Task 2; preserves `LandingCoverProps` and all 4 download links (`QUARK_URL`, `BAIDU_URL`, `GDRIVE_URL`, `GITHUB_RELEASES_URL`) and share copy verbatim.

- [ ] **Step 1: Redesign `LandingCover.tsx` hero, cinema frame, feature grid, and download section**

- Remove fixed radial dot-grid overlay, remove all `#FF5A36` hardcoded accents (replace with Apple System Blue `text-brand-600 dark:text-brand-400` / `bg-brand-600`).
- Top nav: crisp `.glass-nav` with clean brand lockup and Apple pill CTAs.
- Hero section: tight Apple display typography (`font-bold tracking-[-0.03em]`, remove `font-black`), clean single-color primary CTA (`rounded-full` or `rounded-xl` `.glass-btn-primary` without heavy `shadow-lg`), secondary `.glass-pill-btn`, 3 clean Tier 1 live-stats tiles.
- Cinema video frame: crisp Tier 1 hardware-style frame (`rounded-2xl`, hairline border, subtle `shadow-card`, no `rounded-[26px] shadow-2xl`), calm monochrome chrome header, refined play-with-sound button (`hover:bg-brand-600`).
- Feature highlights: 4 crisp Tier 1 cards with clean Apple icon containers and muted monospace index labels.
- Android download section: unbox the outer `.glass-panel` (remove `rounded-[28px]`) onto Tier 0 canvas with a clean Apple section header + hairline divider + 4 Tier 1 channel cards (preserving Quark, Baidu, Google Drive, GitHub Releases URLs, copy handlers, and `v1.2.4` netdisk note accurately).

- [ ] **Step 2: Run tests, typecheck, and build**

Run: `npm run test && npm run typecheck && npm run build` (cwd `comp-web/web`)
Expected: PASS.

- [ ] **Step 3: Commit Task 5**

```bash
git add comp-web/web/src/components/LandingCover.tsx
git commit -m "feat(ui): redesign web landing cover in clean Apple product style"
```

---

### Task 6: Calendar, Whitelist Catalog, Toolbox, and MyHub / Appearance Settings

**Files:**
- Modify: `comp-web/web/src/components/CalendarView.tsx`
- Modify: `comp-web/web/src/components/CatalogView.tsx`
- Modify: `comp-web/web/src/components/ToolboxView.tsx`
- Modify: `comp-web/web/src/components/MyHubView.tsx`
- Modify: `comp-web/web/src/components/SignatureTool.tsx` (light border/divider cleanup if needed)
- Modify: `comp-web/web/src/components/TeamInfoTool.tsx` (light border/divider cleanup if needed)
- Modify: `comp-web/web/src/components/DeveloperOptionsSection.tsx` (light border/divider cleanup if needed)
- Verify untouched: `comp-web/web/src/components/HonorsWallSection.tsx` (check modal rounding/contrast only if needed, preserve paper/ornaments intact)

**Interfaces:**
- Consumes: `.apple-segmented`, `.apple-segmented-item`, `.apple-sheet-body`, `.glass-panel`, `.glass-card`, `.glass-sub`, `.glass-btn-primary`, `.glass-pill-btn` from Task 2; preserves all `MyHubViewProps`, `CalendarViewProps`, `CatalogViewProps`, `ToolboxViewProps`.

- [ ] **Step 1: Refactor `CalendarView.tsx`**

- View mode switcher (`月历` / `时间轴`) uses `.apple-segmented`.
- Month grid panel uses `rounded-2xl` (remove `rounded-3xl`), hairline grid dividers, Apple Calendar solid circular today badge (`bg-[#FF3B30] text-white` or `bg-brand-600 text-white` for selected).
- Unbox annual timeline month groups & desktop side event list so `<CompetitionCard>` items sit on Tier 0/grouped surface without Tier-1-in-Tier-1 collapse.
- Mobile day sheet uses `rounded-t-[20px]`, top grabber handle (`h-1 w-9 rounded-full bg-black/15 dark:bg-white/20`), Tier 1 sticky header + `.apple-sheet-body` scroll area for `<CompetitionCard>`.

- [ ] **Step 2: Refactor `CatalogView.tsx`**

- Replace `bg-gradient-to-br from-amber-400 to-brand-600` dual-month heatmap cells with crisp Apple semantic indicator (solid `bg-brand-600 text-white` with an amber top-right dot or clean split bar — zero rainbow gradient).
- Calm neutral/warm disclaimer strip, clean flat filter chips, crisp Tier 1 catalog cards.

- [ ] **Step 3: Refactor `ToolboxView.tsx` (+ light hairline cleanup in `SignatureTool.tsx`, `TeamInfoTool.tsx`, `DeveloperOptionsSection.tsx`)**

- Replace the 3 `.glass-btn-primary` sub-tab buttons with a single `.apple-segmented` control.
- Refine `media` tool cards and compliance notices into clean Tier 1 cards with calm neutral callout blocks.
- Normalize remaining `border-white/45` dividers in `SignatureTool.tsx`, `TeamInfoTool.tsx`, and `DeveloperOptionsSection.tsx` to crisp hairline `border-black/[0.06] dark:border-white/[0.08]`.

- [ ] **Step 4: Refactor `MyHubView.tsx` (Apple Settings Appearance & Unboxed Card Lists)**

- Top section switcher (`收藏与跟进` / `荣誉墙` / `常用入口` / `设置`) uses `.apple-segmented`.
- Remove the `from-amber-500/15 via-white/55 to-brand-500/10` gradient notice card; replace with clean Tier 1 grouped banner.
- Unbox outer `.glass-panel` around `<CompetitionCard>` grids (favorites/tracking) and `.glass-card` grids (portals) onto Tier 0 canvas with clean Apple section headers.
- Upgrade Appearance card from 「美西螈界面主题与毛玻璃风格」 to **「外观与系统强调色」** (macOS System Settings pattern):
  - **外观模式**：浅色 / 深色 `.apple-segmented`
  - **系统强调色**：4 solid circular Apple swatches (`axolotl` → 系统蓝 `#007AFF`, `glacier` → 青瓷绿 `#0D8A82`, `obsidian` → 星际靛 `#5856D6`, `minimal` → 石墨灰 `#555558`) with concentric ring on active selection (no gradient swatches!)
  - **导航栏通透度**：`.apple-segmented` for `solid` (经典实感) / `frosted` (标准通透) / `clear` (轻盈通透), with clear caption explaining content cards stay crisp solid white/dark.
- Keep `HonorsWallSection` untouched; verify its editor/poster modals look clean under `.glass-modal`.

- [ ] **Step 5: Run full automated checks**

Run: `npm run test && npm run typecheck && npm run build` (cwd `comp-web/web`)
Expected: PASS (all tests, typecheck, and Vite production build succeed).

- [ ] **Step 6: Commit Task 6**

```bash
git add comp-web/web/src/components/CalendarView.tsx comp-web/web/src/components/CatalogView.tsx comp-web/web/src/components/ToolboxView.tsx comp-web/web/src/components/MyHubView.tsx comp-web/web/src/components/SignatureTool.tsx comp-web/web/src/components/TeamInfoTool.tsx comp-web/web/src/components/DeveloperOptionsSection.tsx
git commit -m "feat(ui): redesign calendar, catalog, toolbox, and Apple appearance settings"
```

---

### Task 7: Final Automated Verification & Multi-Viewport Visual Inspection

**Files:**
- Verify across all modified files; apply minor visual polish fixes if browser inspection surfaces any spacing, alignment, or contrast issue.

- [ ] **Step 1: Run complete test & validation suite (Web + Python Pipeline + Brand Assets)**

Run:
- `python scripts/generate-brand-assets.py --verify` (repo root)
- `npm run test && npm run typecheck && npm run build` (`comp-web/web`)
- `python -m pytest -q pipeline/tests && python -m pipeline.validate --out web/public/data` (`comp-web`)

Expected: 100% PASS.

- [ ] **Step 2: Live browser visual audit across Desktop (1440px) & Mobile (390px), Light & Dark modes**

Start `vite preview --port 4173` (or `vite --port 5173`) and inspect via `browser` subagent (returning concise text-only findings) covering:
1. Web Landing Cover (Light & Dark)
2. Overview Home + Urgent Strip + DualMatch + FilterBar + CompetitionCard (Desktop & Mobile, Light & Dark)
3. Calendar View + Mobile Day Sheet
4. Whitelist Catalog View
5. Toolbox View
6. MyHub View — Appearance Switcher (test switching presets + Dark Mode) + Honors Wall regression check
7. Competition Detail Modal

Fix any visual alignment, truncation, or contrast defect discovered, re-verify, and commit polish fixes if any.

- [ ] **Step 3: Report completion & offer GitHub Pages + APK v1.2.6 release push if the user approves the visual result**
