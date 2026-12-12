# Workout PWA

> **Zero login. Zero paywall. Press Start in 2 seconds.**
> An offline-first, battery-friendly bodyweight & A6W workout web app engineered with **SvelteKit (`adapter-static`)**, **Svelte 5**, **TypeScript**, and **Tailwind CSS**.

---

## Why This Exists

Most bodyweight and A6W (Aerobic Weider 6) apps on the App Store force users through a 15-screen onboarding quiz, account creation, and a \$9.99/week paywall before Day 1 even starts.

**Workout PWA** flips that model into a fast, zero-friction, 100% offline Progressive Web App:

- **2-Second Time-to-Workout**: Land on a program page from Safari, tap **Start Day 1**, and go—same-document gesture unlock acquires iOS AudioContext and Screen Wake Lock immediately.
- **Engineered for Minimum Battery Usage**:
  - **True Black OLED UI** (`#000000`) to minimize OLED display draw while Screen Wake Lock is active.
  - **1Hz Sleep-Between-Events State Machine**: No 60fps `requestAnimationFrame` loops; smooth SVG & ring motion is offloaded to GPU-composited CSS transitions.
  - **Compiled Svelte 5 Reactivity**: Zero Virtual DOM reconciliation overhead on timer ticks.
  - **Zero Video / Zero Network Radio**: Inline kilobyte SVGs + synthesized **WebAudio** tones + **Service Worker** precaching.
- **Audio-First Pacing**: Synthesized WebAudio cues and optional Web Speech API voice pacing (`"Up... 1, 2, 3... Down"`) so you never stare at your phone on the floor.
- **100% Offline-First**: Precached shell & prerendered routes via SvelteKit's native `src/service-worker.ts` + local streak and session history in **IndexedDB**.

---

## Program Lineup (JSON-Driven SEO Routes)

Adding a new program is as simple as adding a declarative JSON config under [`src/lib/programs/`](src/lib/programs/):

| Route | Program | Engine Mode | Highlights |
| :--- | :--- | :--- | :--- |
| `/a6w` | **Aerobic Weider 6 (A6W)** | Rep + 3s Hold Pacer | Complete 42-day schedule (1×6 → 3×24), all 6 exercises, 3s hold pacer, streak calendar |
| `/7-minute-workout` | **Scientific 7-Minute Workout** | Interval (`30s / 10s`) | All 12 classic ACSM HICT exercises with audio transitions |
| `/100-pushups` | **100 Pushups Challenge** | Progressive Challenge | 18-day (6-week) tempo-paced push-up progression |
| `/hiit-timer` | **Custom HIIT / Tabata Timer** | Custom Interval Utility | Configurable work/rest/rounds persisted offline in IndexedDB |

---

## Architecture at a Glance

```mermaid
flowchart LR
    JSON["Program JSON Configs<br/>(src/lib/programs/*.json)"] --> Engine["1Hz Workout State Machine<br/>(src/lib/engine/state-machine.ts)"]
    Engine --> Audio["WebAudio Synth +<br/>Web Speech Pacer"]
    Engine --> Hardware["Screen Wake Lock +<br/>Vibration API"]
    Engine --> SVG["GPU CSS-Animated SVG<br/>Exercise Pose"]
    Engine --> IDB["IndexedDB<br/>(Streaks & History)"]
    SW["Native SvelteKit Service Worker<br/>(src/service-worker.ts)"] --> Engine
```

### Non-Intrusive Monetization & SEO Rules

- Every program route is prerendered to static HTML at build time with its full schedule table, instructions, and FAQ.
- **Ad Placement Policy**: Ad slot containers exist strictly on the **overview footer** and **post-workout summary screen**—never inside the active workout player.

---

## Local Development

```bash
pnpm install
pnpm run dev       # Local dev server
pnpm run test      # Run Vitest state-machine & program registry unit tests
pnpm run check     # TypeScript + Svelte typecheck
pnpm run lint      # ESLint check
pnpm run build     # Build static offline PWA into ./build
pnpm run preview   # Preview production static build
```

---

## Documentation

- [`docs/CONCEPT.md`](docs/CONCEPT.md) — Product specification, JSON schema, state machine diagram, and iOS Safari checklist.
