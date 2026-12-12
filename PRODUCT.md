# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Everyday, non-technical iPhone and mobile Safari users searching for quick, free bodyweight workouts (such as A6W, 7-Minute Workout, 100 Pushups, or a simple HIIT timer) who want to start exercising immediately without sign-ups, onboarding quizzes, or weekly subscriptions.

## Product Purpose

Deliver structured, audio-paced bodyweight workouts and interval timers directly in mobile Safari—working completely offline with automatic local progress tracking—while feeling as calm, clear, and effortless as a native iOS utility.

## Positioning

Open the page, tap Start, and follow clear voice/beep cues—zero account creation, zero paywalls, zero technical jargon, and zero clutter during workouts.

## Operating Context

- Primary device: iPhone in Safari or launched from the Home Screen (portrait orientation, one-handed thumb reach, often propped on a floor mat during workouts).
- Secondary device: desktop web browser for browsing schedules or printing/previewing a plan.
- Programs powered by declarative JSON schedules: Aerobic Weider 6 (42 days, 3-second hold pacer), Scientific 7-Minute Workout (12 exercises, 30s/10s), 100 Pushups (18-day progression), and Custom HIIT Timer.
- Offline persistence (IndexedDB), Service Worker caching, Screen Wake Lock, and WebAudio/Speech pacing run silently under the hood—never advertised with technical terminology in the user interface.

## Capabilities and Constraints

- Static SvelteKit (`adapter-static`) web app with prerendered routes (`/`, `/a6w`, `/7-minute-workout`, `/100-pushups`, `/hiit-timer`) for fast load and search indexing.
- All user-facing copy must be plain, everyday human language for non-technical people. Never display technical terms (`IndexedDB`, `Service Worker`, `PWA`, `OLED`, `Wake Lock`, `WebAudio`, `CSS`) or fake/placeholder ad boxes in the UI.
- Active workout screen uses a pure minimalist iOS timer ring and clear phase cues—no stick-figure drawings.
- Clean, calm spacing; no AI marketing hype or generic filler text.

## Brand Commitments

- **Visible Name**: `Workouts`
- **Pinned Aesthetic & Visual References**: Light, minimalistic iPhone iOS aesthetic matching the 3 user-provided UI kit references (pure `#FFFFFF` cards and screens, ultra-light `#F8F9FE` canvas, soft `#EAF2FF` selected-row/card tint, single crisp `#006FFD` iOS blue primary accent, `#1F2024` charcoal ink, `#71727A` secondary slate ink, subtle `#EAECEF` hairlines, rounded day-picker pill strips, native iOS toggle switches, clean circular progress ring, full-width rounded blue buttons, and crisp vector icons with zero raw emoji chrome).

## Evidence on Hand

- Working SvelteKit static codebase with verified 1Hz workout state machine (`src/lib/engine/`), WebAudio/Speech pacer, Wake Lock, IndexedDB persistence, and 4 JSON workout programs (`src/lib/programs/`).
- 3 user-uploaded iOS UI reference images pinning the exact light minimalist visual system.

## Product Principles

1. **Two-second start**: A visitor lands on any workout and can begin Day 1 in a single tap.
2. **Human language only**: Speak like a calm personal trainer, never like a software engineer.
3. **Calm focus during exercise**: During a workout, show only the exercise, the ring, the cue, and large thumb-friendly controls.
4. **Native iOS familiarity**: Use standard iOS patterns (back chevrons, day strips, selectable rows, pill toggles, clean sheets) so nothing feels strange or over-designed.

## Accessibility & Inclusion

- High-contrast text on light surfaces (≥4.5:1 body, ≥3:1 large numerals).
- 44px+ touch targets for one-handed iPhone ergonomics and `env(safe-area-inset-*)` support.
- Audio cues paired with clear visual phase labels so the player works with sound on or muted.
