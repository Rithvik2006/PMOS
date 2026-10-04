# DESIGN.md — TEA visual language (as built)

This document describes how TEA (Talent Engagement & Analytics, AIESEC in Bengaluru) **looks and behaves today**. It is a record of the existing site, not a proposal. Where the code and the intent disagree, both are stated and marked **[drift]**.

Sources: `app/globals.css`, `app/layout.tsx`, `components/ui/*`, `components/shared/*`, and the dashboard, public Rewards, Newsletters and auth pages. Measurements were taken from the running app.

---

## 1. Identity in one paragraph

A dense, technical operations tool. Flat surfaces separated by 1px borders, small uppercase monospace labels, a violet primary on a near-white (or near-black) neutral, sharp-to-slightly-rounded corners, a faint dot grid behind dashboard content, and almost no decoration. Personality comes from **13 selectable themes**, not from the base layout.

---

## 2. Typography

**Current font (a deliberate choice)**
- UI text (headings, body, buttons, tables): the browser serif, **Times New Roman**, set explicitly as `--font-sans: "Times New Roman", Times, serif` in `app/globals.css`. This is the look the site has always had.
- Labels, numbers and small tags: **JetBrains Mono** (`font-mono`, `--font-jetbrains-mono`).
- `html` is `antialiased`; `html { @apply font-sans }`.
- Geist is still loaded in `app/layout.tsx` (`--font-geist-sans`) but is not used for UI text. Switching to it later is a one-line change to `--font-sans`.

**Scale actually used** (Tailwind classes, rough frequency)
| Role | Class | Notes |
|---|---|---|
| Body / table / form text | `text-sm` (14px) | ~486 uses; the default |
| Secondary / helper / meta | `text-xs` (12px) | ~141 uses, usually `text-muted-foreground` |
| Page title (`h1`) | `text-2xl font-semibold tracking-tight` | ~86 uses; one per page, subtitle below in `text-muted-foreground` |
| Section / card title | `text-base` or `text-lg`, `font-medium` / `font-semibold` | `CardTitle` is `text-base` |
| Landing hero (`h1`) | `text-4xl md:text-5xl font-semibold tracking-tight` | only on `/` |
| Inputs | `text-base` (16px) | avoids iOS zoom on focus |

**Label style** (`.label-caps`): `font-mono`, 10px, bold, `tracking-[0.1em]`, uppercase. Used for sidebar nav items, section eyebrows, brand tag and the footer line.

**Numbers**: no `tabular-nums` anywhere; numbers use the same font as surrounding text.

**Copy conventions**: sentence-case page titles ("Reward Approvals", "Page Visibility"); buttons are short verbs ("Approve", "Save", "Add task"); empty states are one muted sentence.

---

## 3. Color

All color goes through CSS variables (oklch) defined in `app/globals.css` and mapped to Tailwind via `@theme inline`. Components use semantic classes (`bg-primary`, `text-muted-foreground`, `border-border`), never raw hex.

**Base (light, `:root`)**
| Token | Value | Use |
|---|---|---|
| `--background` | `oklch(0.985 0.002 264)` | page |
| `--foreground` | `oklch(0.16 0.02 275)` | text (near-black, tinted violet) |
| `--card` / `--popover` | `oklch(1 0 0)` | surfaces |
| `--primary` | `oklch(0.54 0.24 293)` | violet; buttons, links, active nav |
| `--secondary` | `oklch(0.935 0.045 185)` | pale teal |
| `--muted` / `--accent` | ~`oklch(0.955 0.008 275)` / `0.945 0.015 275` | subtle fills, hover |
| `--muted-foreground` | `oklch(0.47 0.025 280)` | secondary text |
| `--border` / `--input` | `oklch(0.895 0.01 275)` | all 1px lines |
| `--destructive` | `oklch(0.58 0.22 25)` | |
| `--success` / `--warning` / `--info` | green 145 / amber 80 / blue 250 | status |
| `--ring` | = primary | focus ring |

**Dark (`.dark`)**: background `oklch(0.155 0.012 275)`, foreground `oklch(0.92 0.008 275)`, primary lifted to `oklch(0.63 0.22 293)`, same hue family so switching themes changes brightness, not identity.

**Charts**: `--chart-1…5` (violet, teal, amber, light violet, deep teal), used by recharts.

**Semantic status mapping**: pass = success (green), fail = destructive (red), pending/other = warning (amber) via `lib/status-colors.ts`; `Badge` has matching `success | warning | info | destructive` variants.

**Themes** (class on `<html>`, via `next-themes`, default `system`)
| Theme | Primary | Background | Radius |
|---|---|---|---|
| Light / Dark | violet 293 | near-white / near-black | 0.3rem |
| High Contrast | black | white | 0.125rem |
| Retro / Vintage | magenta 340 | deep purple | 0 |
| Minimalist | near-black | white | 0.6rem |
| Nature / Earthy | green 145 | warm cream | 0.5rem |
| Solarized Dark | amber 85 | teal-black | 0.35rem |
| Nordic Frost | steel blue 230 | cool white | 0.4rem |
| Midnight Ocean | teal 190 | navy | 0.4rem |
| Roohafza (`rose-quartz`) | deep rose 15 | pale pink | 0.5rem |
| Minecraft | green 145 | stone grey | 0 |
| Terminal | phosphor green 145 | black | 0 |
| Kirik Party | gold 85 | burgundy | 0.5rem |

Each theme redefines the full token set, so every component recolors without code changes.

---

## 4. Spacing & rhythm

Tailwind's 4px scale; the repeating values are:
- **Page stack**: `space-y-6` between top-level blocks (title row, cards, tables). ~105 uses.
- **Inside a card/section**: `space-y-4`; **lists and form rows**: `space-y-2` (or `gap-2`).
- **Grid/flex gaps**: `gap-4` between cards, `gap-2` between inline controls.
- **Card inner spacing**: `--card-spacing` = 1rem (`py-4`, header/content `px-4`); `size="sm"` cards use 0.75rem.
- **Shell**: header `h-14`; sidebar `w-60`; main content `p-4` on phones, `md:p-6` from 768px.
- **Dialogs**: `p-4`, `gap-4` between fields.
- **Controls**: default height 32px (`h-8`), horizontal padding 10px.

---

## 5. Layout principles

- **Dashboard shell** (`DashboardShell`): fixed left sidebar (collapsible, remembered in `localStorage`), 56px top header with notifications, theme toggle and user menu, scrolling `main` over a faint dot grid (`.bg-dot-grid`, 22px, 10% foreground).
- **Sidebar**: sections with `label-caps` headings; items are `label-caps` with a 2px left border, active = `border-primary bg-primary/10 text-primary`, inactive = muted with `hover:bg-accent`. Icons are lucide at `size-4`, keyed by href.
- **Public pages** (`/rewards/*`, `/newsletters`): no sidebar; a top bar with brand and text links, content in `max-w-5xl`, a small footer, on `bg-muted/40`.
- **Auth pages** (`/login`, `/set-password`, forgot/reset): single centered column, `max-w-sm`, brand block above the card, theme toggle top-right, a "Back to home" link above the form.
- **Landing (`/`)**: centered hero (`max-w-3xl`), then a feature-card grid (1 → 2 → 3 columns), footer.
- **Content widths**: forms and help text `max-w-2xl`/`3xl`; wide tables use the full main width.
- **Grids**: stat/metric rows `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`; card pairs `lg:grid-cols-2` (e.g. Junior Manager cards on Performance); never fixed pixel columns.
- **Page header pattern**: title + muted subtitle on the left; controls (period/week navigation, primary action) on the right, wrapping on small screens.
- **State in the URL**: month, week, department and view filters live in query params so a view can be linked.
- **Information grouping**: Team Leader → Junior Manager → record (approvals, comments, performance), shown as nested bordered sections.

---

## 6. Components

All primitives are shadcn-style wrappers on **Base UI** (`@base-ui/react`) in `components/ui/`.

**Button** — `rounded-lg`, 1px transparent border, `text-sm font-medium`, press feedback `active:translate-y-px`, focus `focus-visible:ring-3 ring-ring/50`.
- Variants: `default` (primary fill, hover `/80`), `outline` (border + background), `secondary`, `ghost` (hover muted), `destructive` (tinted red, **not** solid), `link`.
- Sizes: `xs` 24px, `sm` 28px, `default` 32px, `lg` 36px; icon buttons `icon-xs` 24, `icon-sm` 28, `icon` 32, `icon-lg` 36.
- Links styled as buttons use `nativeButton={false} render={<Link … />}`.

**Badge** — 20px tall, `rounded-sm`; variants `default`, `secondary`, `destructive`, `success`, `warning`, `info`, `outline`, `ghost`, `link`. Used for status (Pending/Approved/Rejected), roles, "Custom", "Archived".

**Card** — `rounded-xl border border-border bg-card text-sm`, 1rem vertical padding, `overflow-hidden`; parts `CardHeader`, `CardTitle` (`text-base`), `CardContent`. Tables sit inside `CardContent className="p-0"`. Inner groupings use a plain bordered box (`rounded-lg border p-3/p-4`), sometimes tinted `bg-muted/40`.

**Inputs** — `Input`, `Textarea`, `Select`, `Checkbox`, `Switch`: 32px high, `rounded-lg`, `border-input`, transparent background (`dark:bg-input/30`), 16px text, focus ring as buttons, invalid = destructive border + ring. Checkbox 16px with a larger invisible hit area; Switch 36×20px.
- Labels sit above fields (`FormLabel`), helper text below in `text-xs text-muted-foreground`, errors below in `text-destructive` with `role="alert"` where applicable.

**Table** — `text-sm`, header row with a bottom border, wrapped in an `overflow-x-auto` container; row actions right-aligned (`flex justify-end gap-1`).

**Dialog** — centered, `rounded-xl bg-popover p-4`, `ring-1 ring-foreground/10`, `max-w-sm` (wider via class), backdrop `bg-black/10` + `backdrop-blur-xs`, 100ms fade/zoom; long dialogs `max-h-[90vh] overflow-y-auto`.

**Tabs** — pill list (`bg-muted`, 32px) or `line` variant; **Dropdown menu**, **Avatar** (24/32/40px, rounded-full with a hairline border), **Skeleton**, **Sonner** toasts (success/error for every mutation).

**App-level patterns** (`components/shared`, page-local components)
- `PeriodNav` — ‹ month label › with "Today"; `WeekNav` — bordered pills, active = `bg-primary text-primary-foreground`, "This week" marker.
- `MemberWeekCard`, approvals Team Leader boxes — card → bordered section → tinted sub-box.
- `StandingsHidden` — blurred placeholder rows behind a centered white card with an amber "Being finalised" badge.
- `FileLink` — opens uploads in a dialog; images shown `object-contain`.
- `UserMenu`, `NotificationBell` (red 16px count dot), `ThemeToggle` (icon per theme), `SidebarNav`, `BackLink` (muted, arrow-left, `text-sm`).

---

## 7. Borders & radius

- **Everything is separated by 1px `border-border` lines** — cards, tables, sidebar, header, nested sections, inputs. Elevation is expressed with borders and rings, not shadows.
- **Radius** derives from one token, `--radius` (0.3rem in the base theme): `sm` 0.6×, `md` 0.8×, `lg` 1×, `xl` 1.4×. In practice: cards and dialogs `rounded-xl`, buttons/inputs `rounded-lg`, badges `rounded-sm`, avatars/switches/ripples fully round.
- **Sharp accents**: the brand "T" square, sidebar icon tile and landing feature icon tiles have no radius, only a border and a faint primary tint (`bg-primary/10`).
- Some themes set `--radius` to 0 (Retro, Minecraft, Terminal), which squares everything.

---

## 8. Shadows & elevation

Essentially flat. Cards have no shadow. Dialogs use `ring-1 ring-foreground/10` plus a blurred scrim. Shadows appear only on the switch thumb (`shadow-lg`/`shadow-xs`), the mobile drawer (`shadow-xl`) and a few popovers. There are no glows, colored shadows or drop-shadow stacks.

---

## 9. Imagery & iconography

- **Icons**: `lucide-react`, default stroke, `size-4` in nav/buttons, `size-3.5`/`size-3` in dense controls. Decorative icons sit in small bordered tiles.
- **No stock photography or illustration.** Images are user-uploaded content: avatars, team and MB photos, event photos, newsletter thumbnails and the page-flip newsletter viewer, certificate templates, PDF thumbnails.
- Uploaded images use `object-cover`/`object-contain`, a hairline border and the card radius; thumbnails are fixed-height (`h-16`, `h-32`) with `w-auto`.
- **Charts**: recharts (membership growth, status pie) using the `--chart-*` tokens.
- **Emoji** appear in two page titles (🏆 Leaderboard, Recognitions) and in a few decorative spots; everywhere else UI symbols are icons.

---

## 10. Motion

- **Loading skeletons**: `loading.tsx` screens (generic for the signed-in area; specific for Team Tracker, Audit Cycle, Attendance, Analytics, Approvals and the public Rewards pages) built from `components/shared/page-skeleton.tsx`. Placeholders (`Skeleton`) carry a soft light sweep (`.skeleton-shimmer`, 1.6s, `transform` only).
- **Navigation progress bar** (`NavigationProgress`): a 2px primary bar at the top of the window that starts on a click of an internal link and finishes when the URL changes — the feedback for month/week/filter changes that stay on one page.
- **Page entrance (staggered fade-up)**: the top-level blocks of a page (`main > div > *`: title row, cards, tables) fade up 10px in sequence on first appearance — 420ms, 50ms apart, capped at 350ms. CSS only; plays on mount, not on refreshes or month/week changes; skipped for the loading skeleton.
- **Theme-switch reveal**: choosing a theme grows a circle out from the theme button (View Transitions API, 650ms). Falls back to an instant switch without the API or under reduced motion; the theme always applies even if the transition stalls.
- **Reduced motion**: a global `prefers-reduced-motion` rule collapses all animations and transitions to instant.
- **Click ripple** (`RippleEffect`): one document-level listener adds a 550ms expanding circle (`currentColor` at 30%) to every button/link; skipped when `prefers-reduced-motion` is set. Only `transform` and `opacity`.
- **Button press**: `translate-y-px` on `:active`.
- **Sidebar collapse**: `transition-[width]` 200ms.
- **Dialogs/menus**: `tw-animate-css` fade + zoom, ~100ms.
- **Gift reveal** (landing, `?gift=1`): a ~2s ribbon/panel animation for a one-off reveal.
- **Fun cursors**: opt-in per viewer; each theme has its own SVG cursor (Roohafza = rose petal).
- No page transitions, scroll-triggered animation or looping decorative motion (the skeleton shimmer is the one loop, and only while loading). Reduced-motion is honored globally.

---

## 11. Responsive behavior

- **One breakpoint carries the shell**: below `md` (768px) the sidebar becomes a slide-in drawer opened from a hamburger, with a dark backdrop; at `md` and above it is a docked, collapsible column.
- **Padding**: `p-4` → `md:p-6`; header `px-4 md:px-6`.
- **Grids** step 1 → `sm:` 2 → `lg:` 3/4 columns.
- **Tables** scroll horizontally inside their wrapper; wide action rows wrap.
- **Dialogs** are `calc(100% - 2rem)` wide on phones with an internal scroll.
- **Inputs** are 16px to prevent mobile zoom.
- **[drift] Known mobile problems at 375px**: the landing page header and all `/rewards/*` top navigation overflow horizontally (page widths ~506px and ~596px); most buttons and inputs are 24–32px tall, below a 44px touch target.

---

## 12. Things to avoid (derived from the current conventions and the design audit — confirm before treating as policy)

**Follow the system**
- No hard-coded colors; use semantic tokens so all 13 themes keep working.
- No new font families; change `--font-sans` in one place if the UI font ever changes.
- No new accent colors beyond primary / secondary / status / chart tokens.
- No filled gradients, glows, neon or colored shadows; no heavy drop shadows. Separate with borders.
- Keep corners derived from `--radius`; don't hard-code large radii (`rounded-3xl`, `2.5rem`).
- Keep cards flat and bordered; avoid cards inside cards beyond the existing bordered-section pattern.
- Don't add decorative or looping animation; keep motion to `transform`/`opacity` and respect reduced-motion.

**Known defects not to replicate**
- `outline-none` without a focus replacement (two raw textareas), and `transition-all` in new code.
- Native `window.confirm()` for destructive actions in new work (17 places use it today).
- Invented status text ("SYS.STATUS: OPERATIONAL"), version tags and other decorative jargon.
- Emoji in headings; text smaller than 12px for anything that must be read.
- Layouts that overflow sideways on phones; interactive targets under 44px on touch.
- Numbers in columns without tabular alignment.

---

## 13. Quick reference

- Page = `space-y-6` stack: **title row** → **controls** → **cards**.
- Card = `rounded-xl border bg-card`, `CardTitle text-base`, content `space-y-4`.
- Button default = 32px, `rounded-lg`, primary fill; destructive = tinted red.
- Label = mono 10px bold uppercase, 0.1em tracking.
- Line = 1px `border-border`. Focus = 3px `ring-ring/50`. Press = `translate-y-px`.
- Shell = 56px header, 240px sidebar, `p-4 md:p-6` content over a dot grid.
- State that a user may share (month, week, department) belongs in the URL.
