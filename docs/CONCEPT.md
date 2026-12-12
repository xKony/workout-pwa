# Workout PWA — Product & Technical Concept

## 1. Core Positioning

**Problem**: High-intent bodyweight workout seekers (especially on iOS Safari searching for A6W schedules, 7-minute workouts, or 30-day challenges) hit bloated App Store downloads, forced onboarding quizzes, mandatory sign-ups, and aggressive weekly subscriptions before doing a single rep.

**Solution**: A static, offline-first Progressive Web App driven by a single reusable workout engine where each program lives at a clean SEO landing page and launches into a distraction-free audio-paced player in one tap.

---

## 2. User Journey (2-Second Funnel)

1. **Discover**: User searches *"A6W 42 day schedule"* or *"7 minute workout timer"* in Safari and lands on `/a6w` or `/7-minute-workout`.
2. **Preview**: Page renders immediately with the full schedule table, current day target, and local streak progress (loaded from IndexedDB).
3. **Start (1 Tap)**: User taps **Start Day N** — no account, no quiz, no paywall.
4. **Execute**:
   - `navigator.wakeLock.request('screen')` prevents dimming mid-exercise.
   - WebAudio oscillator beeps (and optional Web Speech voice cues) pace every rep and 3-second isometric hold.
   - Lightweight SVG animations show form and phase transitions without streaming video.
5. **Complete**: Session commits to IndexedDB, increments the streak calendar, releases Wake Lock, and shows the post-workout summary.

---

## 3. Data-Driven Program Engine

Adding a new workout program should require only adding a declarative JSON definition (and any new SVG exercise asset).

### Example Program Schema (`a6w.json`)

```json
{
  "id": "a6w",
  "route": "/a6w",
  "title": "Aerobic Weider 6 (A6W)",
  "engineMode": "rep-hold",
  "timing": {
    "repUpMs": 1200,
    "holdMs": 3000,
    "repDownMs": 1200,
    "restBetweenExercisesMs": 10000,
    "restBetweenSetsMs": 45000
  },
  "audioPacer": {
    "mode": "beeps-and-speech",
    "holdCountdownTicks": true
  },
  "exercises": [
    {
      "id": "a6w-1",
      "name": "Alternating Knee Raise Crunch",
      "svg": "a6w-knee-raise",
      "cue": "Lift shoulder blades off the mat, pull one knee to 90°, hold 3 seconds."
    }
  ],
  "schedule": [
    { "day": 1, "sets": 1, "reps": 6 },
    { "day": 2, "sets": 2, "reps": 6 },
    { "day": 4, "sets": 3, "reps": 6 },
    { "day": 7, "sets": 3, "reps": 8 },
    { "day": 11, "sets": 3, "reps": 10 },
    { "day": 15, "sets": 3, "reps": 12 },
    { "day": 19, "sets": 3, "reps": 14 },
    { "day": 23, "sets": 3, "reps": 16 },
    { "day": 27, "sets": 3, "reps": 18 },
    { "day": 31, "sets": 3, "reps": 20 },
    { "day": 35, "sets": 3, "reps": 22 },
    { "day": 39, "sets": 3, "reps": 24 }
  ]
}
```

---

## 4. Real-Time State Machine

The player uses a deterministic state machine backed by monotonic timestamps (`performance.now()`) rather than drift-prone `setInterval` counters:

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> COUNTDOWN : START_WORKOUT
    COUNTDOWN --> REP_UP : COUNTDOWN_END (rep-hold)
    COUNTDOWN --> WORK : COUNTDOWN_END (interval)

    REP_UP --> HOLD : UP_COMPLETE
    HOLD --> REP_DOWN : HOLD_COMPLETE (3s)
    REP_DOWN --> REP_UP : MORE_REPS
    REP_DOWN --> REST : EXERCISE_COMPLETE
    REP_DOWN --> SUMMARY : WORKOUT_COMPLETE

    WORK --> REST : INTERVAL_COMPLETE
    WORK --> SUMMARY : LAST_INTERVAL_COMPLETE

    REST --> REP_UP : REST_END (rep-hold)
    REST --> WORK : REST_END (interval)

    COUNTDOWN --> PAUSED : PAUSE
    REP_UP --> PAUSED : PAUSE
    HOLD --> PAUSED : PAUSE
    REP_DOWN --> PAUSED : PAUSE
    WORK --> PAUSED : PAUSE
    REST --> PAUSED : PAUSE
    PAUSED --> COUNTDOWN : RESUME
    PAUSED --> REP_UP : RESUME
    PAUSED --> HOLD : RESUME
    PAUSED --> REP_DOWN : RESUME
    PAUSED --> WORK : RESUME
    PAUSED --> REST : RESUME

    SUMMARY --> IDLE : DONE
```

### Reliability Edge Cases to Handle

- **iOS Safari Audio Unlock**: Create/resume `AudioContext` synchronously inside the user's `Start` tap handler.
- **Wake Lock Re-acquisition**: Re-request `navigator.wakeLock` on `document.visibilitychange` when returning to an active workout tab.
- **Background Tab Drift**: Compute remaining phase duration from `phaseEndTimestamp - performance.now()` so timers stay accurate even if the browser throttles timers.

---

## 5. Offline Storage (IndexedDB)

No authentication or cloud database required for MVP:

- `sessions`: `{ id, programId, day, completedAt, durationSec, totalReps }`
- `progress`: `{ programId, completedDays: number[], currentStreak: number, bestStreak: number, lastCompletedDate }`
- `preferences`: `{ audioMode: 'beeps' | 'voice' | 'both' | 'mute', hapticEnabled: boolean, customTimers: TimerPreset[] }`

---

## 6. iOS Safari PWA Polish Checklist

- `viewport-fit=cover` + CSS `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`
- `apple-mobile-web-app-capable`, `apple-touch-icon`, and Web App Manifest (`display: standalone`)
- Subtle, dismissible "Add to Home Screen" guide shown only in Safari browser mode (hidden when launched as installed PWA)
- Zero scroll-jacking, large thumb-friendly controls (48px+ touch targets)
