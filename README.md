# Workout PWA

> **Zero login. Zero paywall. Press Start in 2 seconds.**
> An offline-first, audio-paced bodyweight & A6W workout web app engineered for iOS Safari and mobile browsers.

---

## Why This Exists

Most bodyweight and A6W (Aerobic Weider 6) apps on the App Store force users through a 15-screen onboarding quiz, account creation, and a \$9.99/week paywall before Day 1 even starts.

**Workout PWA** flips that model into a fast, zero-friction, 100% offline Progressive Web App:

- **2-Second Time-to-Workout**: Land on a program page from Safari, tap **Start Day 1**, and go.
- **Audio-First Pacing**: Synthesized **WebAudio API** cues and optional **Web Speech API** voice pacing (`"Up... 1, 2, 3... Down"`) so you never have to crane your neck to watch a phone on the floor.
- **Ultra-Lightweight Visuals**: Kilobyte-sized SVG/Lottie exercise animations instead of battery-draining streaming video packs.
- **100% Offline-First**: Precached shell via **Service Worker** + local streak and session history in **IndexedDB**. Works in parks, basements, and gyms with zero signal.
- **Native-Feeling Hardware APIs**: **Screen Wake Lock** (`navigator.wakeLock`) keeps the screen awake mid-plank, paired with iOS safe-area handling and "Add to Home Screen" install UX.

---

## Program Lineup (SEO + Utility Strategy)

Instead of competing for generic keywords like *"workout app"*, one data-driven workout engine powers dedicated, indexable program routes:

| Route | Program | Engine Mode | Highlights |
| :--- | :--- | :--- | :--- |
| `/a6w` | **Aerobic Weider 6 (A6W)** | Rep + 3s Hold Pacer | Full 42-day schedule, automatic set/rep progression, 3-second isometric hold audio pacer, streak calendar |
| `/7-minute-workout` | **Scientific 7-Minute Workout** | Interval (`30s / 10s`) | Classic 12-exercise HICT circuit with audio transitions |
| `/100-pushups` | **100 Pushups / 200 Situps / 30-Day Plank** | Progressive Challenge | Structured multi-week progression plans |
| `/calisthenics` | **Calisthenics Basics** | Progressive Full-Body | Beginner / Intermediate / Advanced no-equipment tracks |
| `/hiit-timer` | **Custom HIIT / Tabata / EMOM Timer** | Custom Interval Utility | Configurable work/rest/rounds utility for daily repeat traffic |

---

## Architecture at a Glance

```mermaid
flowchart LR
    JSON["Program JSON Configs<br/>(/a6w, /7-minute-workout, ...)"] --> Engine["Workout State Machine<br/>(IDLE → COUNTDOWN → WORK/HOLD → REST → SUMMARY)"]
    Engine --> Audio["WebAudio Synth +<br/>Web Speech Pacer"]
    Engine --> Hardware["Screen Wake Lock +<br/>Vibration API"]
    Engine --> SVG["Lightweight SVG<br/>Exercise Animator"]
    Engine --> IDB["IndexedDB<br/>(Streaks & History)"]
    SW["Service Worker<br/>(Offline App Shell)"] --> Engine
```

### Non-Intrusive Monetization & SEO Rules

- Every program gets a static, crawlable landing page with its full schedule table, exercise instructions, and structured data.
- **Ad Placement Policy**: Clean ad slots are restricted strictly to the **program overview footer** and **post-workout summary screen**—never inside the active workout player and never blocking the timer.

---

## Documentation

- [`docs/CONCEPT.md`](docs/CONCEPT.md) — Full product concept, workout state machine specification, JSON program schema, IndexedDB model, and build roadmap.

---

## Roadmap

- [x] Product concept, UX flows, and interactive prototype
- [ ] Phase 1: Core PWA scaffold, offline Service Worker, and IndexedDB persistence layer
- [ ] Phase 2: Real-time workout state machine + WebAudio/Speech pacer + Screen Wake Lock
- [ ] Phase 3: Flagship `/a6w` 42-day program with SVG animations & streak calendar
- [ ] Phase 4: `/7-minute-workout`, `/100-pushups`, and `/hiit-timer` via JSON configs
- [ ] Phase 5: Lighthouse 100/100/100/100 PWA & SEO audit + deployment
