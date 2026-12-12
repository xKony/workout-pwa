# Design System — Workouts

## Aesthetic Direction

Light, minimalistic, native iPhone iOS utility with first-class iOS Dark Mode support. Anchored to approved Option B (`.impeccable/mocks/comp-b.jpg`): immediate circular progress ring, calm whitespace, rounded selectable rows, native iOS pill switches, and plain everyday language with zero technical jargon.

## App Shell & Navigation

- **Standalone App Frame**: Edge-to-edge on mobile (`100dvh`, `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`), centered phone-proportion sheet (`max-w-[430px]`, `32px` radius, soft elevation shadow) on desktop. No website header, hero marketing copy, website footer, or bottom tab bar.
- **Navigation & Ad Space**: Top-right Settings gear button on Home (`/`) opens the dedicated Settings screen (`/settings` with `< Workouts` back navigation). Bottom strip on Home (`/`) and Post-Workout Summary is intentionally kept clear (`data-ad-slot`) for a future non-intrusive mobile banner ad—never during active workouts.
- **Dedicated Screens**:
  - `/` — Workouts home list + top-right Settings button + reserved bottom ad strip
  - `/[slug]` — Program screen (Option B Immediate Ring Hero + Schedule/Start + Exercise list + Beeps/Voice footer)
  - `ScheduleView` — Full-screen day picker grid & schedule breakdown
  - `WorkoutPlayer` — Full-screen minimalist timer ring + Workout Complete summary (with reserved bottom ad strip)
  - `/settings` — Dedicated Settings screen (Appearance Light / Dark / Auto, Sound & Pacing toggles, Timer defaults for Countdown / HIIT Work / Rest / Rounds, iPhone Home Screen guide, Reset progress)

## Color Tokens (`src/app.css`)

| Token | Light Mode (Default) | Dark Mode (iOS OLED) | Role |
| :--- | :--- | :--- | :--- |
| `--bg-app` | `#ffffff` | `#000000` | Primary screen surface |
| `--bg-backdrop` | `#f8f9fe` | `#0a0a0c` | Desktop outer backdrop |
| `--bg-surface` | `#ffffff` | `#1c1c1e` | Cards and list rows |
| `--bg-subtle` | `#f4f6fa` | `#242426` | Segmented tracks, inactive pills |
| `--bg-tint` | `#eaf2ff` | `#0a2540` | Selected rows, featured items |
| `--border` | `#eaecef` | `#2c2c2e` | 1px row & divider hairlines |
| `--text-primary` | `#1f2024` | `#f5f5f7` | Headings, active labels, numerals |
| `--text-secondary` | `#71727a` | `#98989f` | Subtitles, metadata, form cues |
| `--text-tertiary` | `#8f9098` | `#636366` | Chevrons, muted icons |
| `--accent` | `#006ffd` | `#0a84ff` | Primary CTAs, active ring, toggles |
| `--hold-accent` | `#16a34a` | `#30d158` | Active isometric Hold phase ring |
| `--ring-track` | `#eaf2ff` | `#1b2838` | Circular progress & top bar track |
| `--toggle-off` | `#d4d6dd` | `#39393d` | Inactive iOS toggle track |

## Typography

- **Family**: Native Apple / system sans stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", ...`).
- **Scale**: Large page titles `28px` bold (`-0.02em`), workout ring numerals `56px` bold `tabular-nums`, ring center label `26px` bold, nav titles `16–17px` semibold, row labels `15px` medium, metadata `13–14px` regular, tab labels `11px` medium.
- **Voice**: Plain, concise everyday English. Never display developer jargon (`IndexedDB`, `PWA`, `Service Worker`, `Wake Lock`, `OLED`, `WebAudio`) or marketing fluff.

## Components & Iconography

- **Icons (`src/lib/components/Icon.svelte`)**: Crisp monochrome `1.9px` stroke vector SVGs—zero raw emoji or Unicode symbols.
- **Buttons**: `12px` radius, `48px` touch height; primary filled `--accent`, secondary `1.5px` outlined `--accent`.
- **Selectable Rows**: `12px` radius, `1px` `--border` when resting, `--bg-tint` fill with `--accent` checkmark when active.
- **Switches (`IosToggle.svelte`)**: `48×28px` native iOS pill switches with smooth `200ms` thumb translation.
- **Motion**: State-driven CSS transitions (`150–350ms`) and 1Hz ring progression (`0.85s linear`); no decorative loops or page-load choreography.
