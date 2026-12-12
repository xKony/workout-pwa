import type {
	ActivePhase,
	EngineEvent,
	EngineSnapshot,
	PlayerPhase,
	WorkoutSessionConfig
} from './types';

export interface EngineCallbacks {
	onEvent: (event: EngineEvent) => void;
}

export interface Clock {
	now: () => number;
	setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
	clearTimeout: (handle: ReturnType<typeof setTimeout>) => void;
}

const defaultClock: Clock = {
	now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
	setTimeout: (fn, ms) => setTimeout(fn, ms),
	clearTimeout: (handle) => clearTimeout(handle)
};

/**
 * Deterministic, low-battery workout state machine.
 *
 * Instead of running a 60fps requestAnimationFrame loop, this engine schedules a single
 * timer to the next 1-second display boundary or exact phase boundary, allowing the CPU
 * to sleep between cues while CSS transitions animate rings and SVGs on the GPU.
 */
export class WorkoutEngine {
	private config: WorkoutSessionConfig;
	private callbacks: EngineCallbacks;
	private clock: Clock;

	private phaseId = 0;
	private phase: PlayerPhase = 'IDLE';
	private previousPhase: ActivePhase | null = null;
	private setIndex = 1;
	private exerciseIndex = 0;
	private repIndex = 1;
	private completedReps = 0;

	private phaseDurationMs = 0;
	private phaseEndTimestamp = 0;
	private pausedRemainingMs = 0;

	private runStartTimestamp = 0;
	private accumulatedElapsedMs = 0;
	private lastNotifiedWholeSec = -1;
	private timerHandle: ReturnType<typeof setTimeout> | null = null;

	private static readonly BOUNDARY_TOLERANCE_MS = 25;

	constructor(config: WorkoutSessionConfig, callbacks: EngineCallbacks, clock: Clock = defaultClock) {
		this.config = config;
		this.callbacks = callbacks;
		this.clock = clock;
	}

	public getSnapshot(): EngineSnapshot {
		const now = this.clock.now();
		const phaseRemainingMs = this.computePhaseRemainingMs(now);
		const elapsedMs = this.computeElapsedMs(now);
		const exercises = this.config.program.exercises;
		const currentExercise = exercises[this.exerciseIndex] ?? exercises[0];
		const nextExercise = this.computeNextExercise();

		const displaySeconds =
			this.phase === 'IDLE' || this.phase === 'SUMMARY'
				? 0
				: this.computeDisplaySeconds(phaseRemainingMs);

		return {
			phaseId: this.phaseId,
			phase: this.phase,
			previousPhase: this.previousPhase,
			day: this.config.day,
			setIndex: this.setIndex,
			totalSets: this.config.sets,
			exerciseIndex: this.exerciseIndex,
			totalExercises: exercises.length,
			repIndex: this.repIndex,
			totalReps: this.config.reps,
			phaseRemainingMs,
			phaseDurationMs: this.phaseDurationMs,
			displaySeconds,
			elapsedMs,
			completedReps: this.completedReps,
			currentExercise,
			nextExercise
		};
	}

	public start(): void {
		this.clearTimer();
		this.setIndex = 1;
		this.exerciseIndex = 0;
		this.repIndex = 1;
		this.completedReps = 0;
		this.accumulatedElapsedMs = 0;
		this.previousPhase = null;
		this.runStartTimestamp = this.clock.now();

		const countdownMs = Math.max(0, this.config.timing.countdownSec * 1000);
		if (countdownMs > 0) {
			this.enterPhase('COUNTDOWN', countdownMs);
		} else {
			this.enterFirstWorkPhase();
		}
	}

	public pause(): void {
		if (this.phase === 'IDLE' || this.phase === 'PAUSED' || this.phase === 'SUMMARY') {
			return;
		}
		const now = this.clock.now();
		this.clearTimer();
		this.pausedRemainingMs = Math.max(0, this.phaseEndTimestamp - now);
		this.accumulatedElapsedMs += Math.max(0, now - this.runStartTimestamp);
		this.previousPhase = this.phase;
		this.phase = 'PAUSED';

		this.callbacks.onEvent({
			type: 'PHASE_CHANGE',
			phase: 'PAUSED',
			snapshot: this.getSnapshot()
		});
	}

	public resume(): void {
		if (this.phase !== 'PAUSED' || !this.previousPhase) {
			return;
		}
		const now = this.clock.now();
		this.phase = this.previousPhase;
		this.previousPhase = null;
		this.runStartTimestamp = now;
		this.phaseEndTimestamp = now + this.pausedRemainingMs;
		this.lastNotifiedWholeSec = this.computeDisplaySeconds(this.pausedRemainingMs);

		this.callbacks.onEvent({
			type: 'PHASE_CHANGE',
			phase: this.phase,
			snapshot: this.getSnapshot()
		});
		this.scheduleNextTick();
	}

	public skipPhase(): void {
		if (this.phase === 'IDLE' || this.phase === 'SUMMARY') return;
		if (this.phase === 'PAUSED' && this.previousPhase) {
			const now = this.clock.now();
			this.phase = this.previousPhase;
			this.previousPhase = null;
			this.runStartTimestamp = now;
		}
		this.clearTimer();
		this.advancePhase();
	}

	public skipExercise(): void {
		if (this.phase === 'IDLE' || this.phase === 'SUMMARY') return;
		if (this.phase === 'PAUSED' && this.previousPhase) {
			this.phase = this.previousPhase;
			this.previousPhase = null;
			this.runStartTimestamp = this.clock.now();
		}
		this.clearTimer();

		const lastExerciseIdx = this.config.program.exercises.length - 1;
		if (this.exerciseIndex < lastExerciseIdx) {
			this.exerciseIndex++;
			this.repIndex = 1;
			this.enterFirstWorkPhase();
		} else if (this.setIndex < this.config.sets) {
			this.setIndex++;
			this.exerciseIndex = 0;
			this.repIndex = 1;
			this.enterFirstWorkPhase();
		} else {
			this.completeWorkout();
		}
	}

	public finishEarly(): void {
		if (this.phase === 'IDLE' || this.phase === 'SUMMARY') return;
		this.completeWorkout();
	}

	public stop(): void {
		this.clearTimer();
		this.phase = 'IDLE';
		this.previousPhase = null;
		this.phaseDurationMs = 0;
		this.phaseEndTimestamp = 0;
		this.pausedRemainingMs = 0;
	}

	/**
	 * Deterministic step method useful for unit tests and manual clock advancement.
	 */
	public tick(): void {
		if (this.phase === 'IDLE' || this.phase === 'PAUSED' || this.phase === 'SUMMARY') {
			return;
		}
		const now = this.clock.now();
		const remainingMs = this.phaseEndTimestamp - now;

		if (remainingMs <= WorkoutEngine.BOUNDARY_TOLERANCE_MS) {
			this.advancePhase();
			return;
		}

		const wholeSec = this.computeDisplaySeconds(remainingMs);
		if (wholeSec !== this.lastNotifiedWholeSec) {
			this.lastNotifiedWholeSec = wholeSec;
			const snapshot = this.getSnapshot();

			if (this.phase === 'HOLD') {
				const totalHoldSec = Math.max(1, Math.round(this.phaseDurationMs / 1000));
				const elapsedHoldSec = totalHoldSec - wholeSec + 1;
				if (elapsedHoldSec >= 1 && elapsedHoldSec <= totalHoldSec) {
					this.callbacks.onEvent({
						type: 'HOLD_TICK',
						count: elapsedHoldSec,
						total: totalHoldSec,
						snapshot
					});
				}
			} else if (
				(this.phase === 'COUNTDOWN' || this.phase === 'REST' || this.phase === 'SET_REST' || this.phase === 'WORK') &&
				wholeSec <= 3 &&
				wholeSec >= 1
			) {
				this.callbacks.onEvent({
					type: 'COUNTDOWN_TICK',
					remainingSec: wholeSec,
					snapshot
				});
			}

			this.callbacks.onEvent({ type: 'TICK', snapshot });
		}

		this.scheduleNextTick();
	}

	private enterFirstWorkPhase(): void {
		if (this.config.program.mode === 'rep-hold') {
			const upMs = Math.max(300, (this.config.timing.repUpSec ?? 1.2) * 1000);
			this.enterPhase('REP_UP', upMs);
		} else {
			const workMs = Math.max(1000, (this.config.timing.workSec ?? 30) * 1000);
			this.enterPhase('WORK', workMs);
		}
	}

	private enterPhase(nextPhase: ActivePhase, durationMs: number): void {
		this.clearTimer();
		const now = this.clock.now();
		this.phaseId++;
		this.phase = nextPhase;
		this.phaseDurationMs = durationMs;
		this.phaseEndTimestamp = now + durationMs;
		this.lastNotifiedWholeSec = this.computeDisplaySeconds(durationMs);

		const snapshot = this.getSnapshot();
		this.callbacks.onEvent({
			type: 'PHASE_CHANGE',
			phase: nextPhase,
			snapshot
		});

		if (nextPhase === 'HOLD') {
			const totalHoldSec = Math.max(1, Math.round(durationMs / 1000));
			this.callbacks.onEvent({
				type: 'HOLD_TICK',
				count: 1,
				total: totalHoldSec,
				snapshot
			});
		}

		this.scheduleNextTick();
	}

	private advancePhase(): void {
		const { program, timing, reps, sets } = this.config;
		const lastExerciseIdx = program.exercises.length - 1;

		if (this.phase === 'COUNTDOWN') {
			this.enterFirstWorkPhase();
			return;
		}

		if (program.mode === 'rep-hold') {
			if (this.phase === 'REP_UP') {
				const holdMs = Math.max(0, (timing.holdSec ?? 3) * 1000);
				if (holdMs > 0) {
					this.enterPhase('HOLD', holdMs);
				} else {
					const downMs = Math.max(300, (timing.repDownSec ?? 1.2) * 1000);
					this.enterPhase('REP_DOWN', downMs);
				}
				return;
			}

			if (this.phase === 'HOLD') {
				const downMs = Math.max(300, (timing.repDownSec ?? 1.2) * 1000);
				this.enterPhase('REP_DOWN', downMs);
				return;
			}

			if (this.phase === 'REP_DOWN') {
				this.completedReps++;
				if (this.repIndex < reps) {
					this.repIndex++;
					const upMs = Math.max(300, (timing.repUpSec ?? 1.2) * 1000);
					this.enterPhase('REP_UP', upMs);
					return;
				}
				// Exercise finished
				if (this.exerciseIndex < lastExerciseIdx) {
					const restMs = Math.max(0, timing.restBetweenExercisesSec * 1000);
					if (restMs > 0) {
						this.enterPhase('REST', restMs);
					} else {
						this.exerciseIndex++;
						this.repIndex = 1;
						this.enterFirstWorkPhase();
					}
					return;
				}
				// Set finished
				if (this.setIndex < sets) {
					const setRestMs = Math.max(0, timing.restBetweenSetsSec * 1000);
					if (setRestMs > 0) {
						this.enterPhase('SET_REST', setRestMs);
					} else {
						this.setIndex++;
						this.exerciseIndex = 0;
						this.repIndex = 1;
						this.enterFirstWorkPhase();
					}
					return;
				}
				this.completeWorkout();
				return;
			}

			if (this.phase === 'REST') {
				this.exerciseIndex++;
				this.repIndex = 1;
				this.enterFirstWorkPhase();
				return;
			}

			if (this.phase === 'SET_REST') {
				this.setIndex++;
				this.exerciseIndex = 0;
				this.repIndex = 1;
				this.enterFirstWorkPhase();
				return;
			}
		} else {
			// Interval mode (7-Minute Workout, HIIT / Tabata)
			if (this.phase === 'WORK') {
				this.completedReps++;
				if (this.exerciseIndex < lastExerciseIdx) {
					const restMs = Math.max(0, timing.restBetweenExercisesSec * 1000);
					if (restMs > 0) {
						this.enterPhase('REST', restMs);
					} else {
						this.exerciseIndex++;
						this.enterFirstWorkPhase();
					}
					return;
				}
				if (this.setIndex < sets) {
					const setRestMs = Math.max(0, timing.restBetweenSetsSec * 1000);
					if (setRestMs > 0) {
						this.enterPhase('SET_REST', setRestMs);
					} else {
						this.setIndex++;
						this.exerciseIndex = 0;
						this.enterFirstWorkPhase();
					}
					return;
				}
				this.completeWorkout();
				return;
			}

			if (this.phase === 'REST') {
				this.exerciseIndex++;
				this.enterFirstWorkPhase();
				return;
			}

			if (this.phase === 'SET_REST') {
				this.setIndex++;
				this.exerciseIndex = 0;
				this.enterFirstWorkPhase();
				return;
			}
		}
	}

	private completeWorkout(): void {
		this.clearTimer();
		const now = this.clock.now();
		if (this.phase !== 'PAUSED') {
			this.accumulatedElapsedMs += Math.max(0, now - this.runStartTimestamp);
		}
		this.phase = 'SUMMARY';
		this.previousPhase = null;
		this.phaseDurationMs = 0;
		this.phaseEndTimestamp = now;
		this.pausedRemainingMs = 0;

		const snapshot = this.getSnapshot();
		this.callbacks.onEvent({ type: 'PHASE_CHANGE', phase: 'SUMMARY', snapshot });
		this.callbacks.onEvent({ type: 'COMPLETE', snapshot });
	}

	private scheduleNextTick(): void {
		this.clearTimer();
		const now = this.clock.now();
		const remainingMs = Math.max(0, this.phaseEndTimestamp - now);
		if (remainingMs <= WorkoutEngine.BOUNDARY_TOLERANCE_MS) {
			this.timerHandle = this.clock.setTimeout(() => this.tick(), 0);
			return;
		}
		// Schedule to the exact next integer-second boundary (or phase end) so browser jitter never skips a second
		const currentSec = this.computeDisplaySeconds(remainingMs);
		const nextBoundaryRemainingMs = (currentSec - 1) * 1000;
		const delay = Math.max(10, remainingMs - nextBoundaryRemainingMs);
		this.timerHandle = this.clock.setTimeout(() => this.tick(), delay);
	}

	private computeDisplaySeconds(remainingMs: number): number {
		if (remainingMs <= WorkoutEngine.BOUNDARY_TOLERANCE_MS) return 0;
		return Math.max(1, Math.ceil((remainingMs - WorkoutEngine.BOUNDARY_TOLERANCE_MS) / 1000));
	}

	private clearTimer(): void {
		if (this.timerHandle !== null) {
			this.clock.clearTimeout(this.timerHandle);
			this.timerHandle = null;
		}
	}

	private computePhaseRemainingMs(now: number): number {
		if (this.phase === 'PAUSED') return this.pausedRemainingMs;
		if (this.phase === 'IDLE' || this.phase === 'SUMMARY') return 0;
		return Math.max(0, this.phaseEndTimestamp - now);
	}

	private computeElapsedMs(now: number): number {
		if (this.phase === 'IDLE') return 0;
		if (this.phase === 'PAUSED' || this.phase === 'SUMMARY') return this.accumulatedElapsedMs;
		return this.accumulatedElapsedMs + Math.max(0, now - this.runStartTimestamp);
	}

	private computeNextExercise() {
		const exercises = this.config.program.exercises;
		if (this.exerciseIndex + 1 < exercises.length) {
			return exercises[this.exerciseIndex + 1];
		}
		if (this.setIndex < this.config.sets) {
			return exercises[0];
		}
		return null;
	}
}
