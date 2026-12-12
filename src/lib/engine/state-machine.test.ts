import { describe, expect, it } from 'vitest';
import { WorkoutEngine, type Clock } from './state-machine';
import type { EngineEvent, ProgramConfig, WorkoutSessionConfig } from './types';

function createManualClock() {
	let currentMs = 0;
	let nextId = 1;
	const pending = new Map<number, { at: number; fn: () => void }>();

	const clock: Clock = {
		now: () => currentMs,
		setTimeout: (fn, ms) => {
			const id = nextId++;
			pending.set(id, { at: currentMs + ms, fn });
			return id as unknown as ReturnType<typeof setTimeout>;
		},
		clearTimeout: (handle) => {
			pending.delete(handle as unknown as number);
		}
	};

	function advance(ms: number) {
		const target = currentMs + ms;
		while (true) {
			let earliestId: number | null = null;
			let earliestAt = Infinity;
			for (const [id, task] of pending.entries()) {
				if (task.at <= target && task.at < earliestAt) {
					earliestAt = task.at;
					earliestId = id;
				}
			}
			if (earliestId === null) break;
			const task = pending.get(earliestId)!;
			pending.delete(earliestId);
			currentMs = task.at;
			task.fn();
		}
		currentMs = target;
	}

	return { clock, advance };
}

const mockRepHoldProgram: ProgramConfig = {
	id: 'test-a6w',
	slug: 'test-a6w',
	name: 'Test A6W',
	shortName: 'Test A6W',
	badge: 'Test',
	tagline: '',
	description: '',
	mode: 'rep-hold',
	timing: {
		countdownSec: 2,
		repUpSec: 1,
		holdSec: 3,
		repDownSec: 1,
		restBetweenExercisesSec: 2,
		restBetweenSetsSec: 3
	},
	exercises: [
		{ id: 'e1', name: 'Ex 1', cue: '', svg: 'a6w-ex1' },
		{ id: 'e2', name: 'Ex 2', cue: '', svg: 'a6w-ex2' }
	],
	schedule: [{ day: 1, sets: 2, reps: 2 }],
	seo: { title: '', description: '', keywords: [] },
	faq: []
};

const mockIntervalProgram: ProgramConfig = {
	...mockRepHoldProgram,
	id: 'test-hiit',
	slug: 'test-hiit',
	mode: 'interval',
	timing: {
		countdownSec: 2,
		workSec: 5,
		restBetweenExercisesSec: 2,
		restBetweenSetsSec: 3
	},
	exercises: [
		{ id: 'h1', name: 'Jumping Jacks', cue: '', svg: 'jumping-jacks' },
		{ id: 'h2', name: 'Plank', cue: '', svg: 'plank' }
	]
};

describe('WorkoutEngine state machine', () => {
	it('runs a full rep-hold session with 1-2-3 hold ticks and transitions to SUMMARY', () => {
		const { clock, advance } = createManualClock();
		const events: EngineEvent[] = [];

		const config: WorkoutSessionConfig = {
			program: mockRepHoldProgram,
			day: 1,
			sets: 1,
			reps: 2,
			timing: mockRepHoldProgram.timing
		};

		const engine = new WorkoutEngine(config, { onEvent: (e) => events.push(e) }, clock);
		engine.start();

		expect(engine.getSnapshot().phase).toBe('COUNTDOWN');

		// Countdown 2s -> REP_UP
		advance(2000);
		expect(engine.getSnapshot().phase).toBe('REP_UP');

		// REP_UP 1s -> HOLD (3s)
		advance(1000);
		expect(engine.getSnapshot().phase).toBe('HOLD');

		// Advance through 3s HOLD -> REP_DOWN
		advance(3000);
		expect(engine.getSnapshot().phase).toBe('REP_DOWN');

		const holdCounts = events
			.filter((e): e is Extract<EngineEvent, { type: 'HOLD_TICK' }> => e.type === 'HOLD_TICK')
			.map((e) => e.count);
		expect(holdCounts).toEqual([1, 2, 3]);

		// REP_DOWN 1s -> Rep 2 REP_UP
		advance(1000);
		expect(engine.getSnapshot().phase).toBe('REP_UP');
		expect(engine.getSnapshot().repIndex).toBe(2);
		expect(engine.getSnapshot().completedReps).toBe(1);

		// Complete Rep 2 (1s up + 3s hold + 1s down) -> REST before Ex 2
		advance(5000);
		expect(engine.getSnapshot().phase).toBe('REST');
		expect(engine.getSnapshot().completedReps).toBe(2);

		// Rest 2s -> Ex 2 Rep 1
		advance(2000);
		expect(engine.getSnapshot().phase).toBe('REP_UP');
		expect(engine.getSnapshot().exerciseIndex).toBe(1);
		expect(engine.getSnapshot().repIndex).toBe(1);

		// Complete both reps of Ex 2 (2 * 5s) -> SUMMARY
		advance(10000);
		expect(engine.getSnapshot().phase).toBe('SUMMARY');
		expect(engine.getSnapshot().completedReps).toBe(4);
		expect(events.some((e) => e.type === 'COMPLETE')).toBe(true);
	});

	it('preserves exact remaining time and elapsed time across pause and resume', () => {
		const { clock, advance } = createManualClock();
		const engine = new WorkoutEngine(
			{
				program: mockIntervalProgram,
				day: 1,
				sets: 1,
				reps: 1,
				timing: mockIntervalProgram.timing
			},
			{ onEvent: () => {} },
			clock
		);

		engine.start();
		advance(2000); // Finish countdown -> enter WORK (5000ms)
		expect(engine.getSnapshot().phase).toBe('WORK');

		advance(2000); // 3000ms left in WORK
		engine.pause();
		expect(engine.getSnapshot().phase).toBe('PAUSED');
		expect(engine.getSnapshot().phaseRemainingMs).toBe(3000);
		const elapsedAtPause = engine.getSnapshot().elapsedMs;

		// Wait 10 seconds while paused — neither remaining nor elapsed should drift
		advance(10_000);
		expect(engine.getSnapshot().phase).toBe('PAUSED');
		expect(engine.getSnapshot().phaseRemainingMs).toBe(3000);
		expect(engine.getSnapshot().elapsedMs).toBe(elapsedAtPause);

		engine.resume();
		expect(engine.getSnapshot().phase).toBe('WORK');
		advance(3000); // Remaining 3s finishes -> REST
		expect(engine.getSnapshot().phase).toBe('REST');
	});

	it('supports interval mode through multiple sets with SET_REST', () => {
		const { clock, advance } = createManualClock();
		const engine = new WorkoutEngine(
			{
				program: mockIntervalProgram,
				day: 1,
				sets: 2,
				reps: 1,
				timing: mockIntervalProgram.timing
			},
			{ onEvent: () => {} },
			clock
		);

		engine.start();
		advance(2000); // countdown -> ex1 WORK
		advance(5000); // ex1 WORK -> REST
		advance(2000); // REST -> ex2 WORK
		advance(5000); // ex2 WORK -> SET_REST
		expect(engine.getSnapshot().phase).toBe('SET_REST');
		expect(engine.getSnapshot().setIndex).toBe(1);

		advance(3000); // SET_REST -> set 2 ex1 WORK
		expect(engine.getSnapshot().phase).toBe('WORK');
		expect(engine.getSnapshot().setIndex).toBe(2);
		expect(engine.getSnapshot().exerciseIndex).toBe(0);

		advance(5000 + 2000 + 5000); // finish set 2 -> SUMMARY
		expect(engine.getSnapshot().phase).toBe('SUMMARY');
		expect(engine.getSnapshot().completedReps).toBe(4);
	});

	it('supports skipPhase, skipExercise, and finishEarly', () => {
		const { clock } = createManualClock();
		const engine = new WorkoutEngine(
			{
				program: mockRepHoldProgram,
				day: 1,
				sets: 1,
				reps: 2,
				timing: mockRepHoldProgram.timing
			},
			{ onEvent: () => {} },
			clock
		);

		engine.start();
		expect(engine.getSnapshot().phase).toBe('COUNTDOWN');

		engine.skipPhase();
		expect(engine.getSnapshot().phase).toBe('REP_UP');

		engine.skipExercise();
		expect(engine.getSnapshot().exerciseIndex).toBe(1);

		engine.finishEarly();
		expect(engine.getSnapshot().phase).toBe('SUMMARY');
	});

	it('never skips a second when browser setTimeout wakes up 6ms early', () => {
		let currentMs = 0;
		let nextId = 1;
		const pending = new Map<number, { at: number; fn: () => void }>();

		// Simulate real browser timer jitter firing 6ms early on every 1000ms timer
		const jitterClock: Clock = {
			now: () => currentMs,
			setTimeout: (fn, ms) => {
				const id = nextId++;
				const jitter = ms >= 900 ? -6 : 0;
				pending.set(id, { at: currentMs + Math.max(1, ms + jitter), fn });
				return id as unknown as ReturnType<typeof setTimeout>;
			},
			clearTimeout: (handle) => {
				pending.delete(handle as unknown as number);
			}
		};

		const eventsLog: Array<{ sec: number; at: number }> = [];
		const countdownConfig: WorkoutSessionConfig = {
			program: mockIntervalProgram,
			day: 1,
			sets: 1,
			reps: 1,
			timing: { ...mockIntervalProgram.timing, countdownSec: 5 }
		};

		const engine = new WorkoutEngine(
			countdownConfig,
			{
				onEvent: (e) => {
					if (e.snapshot.phase === 'COUNTDOWN' && (e.type === 'PHASE_CHANGE' || e.type === 'TICK')) {
						eventsLog.push({
							sec: Math.max(1, Math.ceil((e.snapshot.phaseRemainingMs - 20) / 1000)),
							at: currentMs
						});
					}
				}
			},
			jitterClock
		);

		engine.start();
		for (let i = 0; i < 20; i++) {
			let earliestId: number | null = null;
			let earliestAt = Infinity;
			for (const [id, task] of pending.entries()) {
				if (task.at < earliestAt) {
					earliestAt = task.at;
					earliestId = id;
				}
			}
			if (earliestId === null || earliestAt > 5100) break;
			const task = pending.get(earliestId)!;
			pending.delete(earliestId);
			currentMs = task.at;
			task.fn();
		}

		expect(eventsLog.map((e) => e.sec)).toEqual([5, 4, 3, 2, 1]);
		// Every second boundary must fire within ±50ms of its true second (not delayed by a whole second!)
		expect(eventsLog[1].at).toBeLessThan(1050);
		expect(eventsLog[2].at).toBeLessThan(2050);
		expect(eventsLog[3].at).toBeLessThan(3050);
		expect(eventsLog[4].at).toBeLessThan(4050);
	});
});
