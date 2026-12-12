import { describe, expect, it } from 'vitest';
import { PROGRAMS, estimateSessionMinutes, getDaySchedule, getProgramBySlug } from './registry';

describe('Program JSON registry', () => {
	it('registers all core programs with unique slugs', () => {
		const slugs = PROGRAMS.map((p) => p.slug);
		expect(new Set(slugs).size).toBe(slugs.length);
		expect(slugs).toEqual(
			expect.arrayContaining(['a6w', '7-minute-workout', '100-pushups', 'hiit-timer'])
		);
	});

	it('has a complete 42-day A6W schedule with 6 exercises and progressive reps', () => {
		const a6w = getProgramBySlug('a6w');
		expect(a6w).toBeDefined();
		expect(a6w!.exercises).toHaveLength(6);
		expect(a6w!.schedule).toHaveLength(42);
		expect(a6w!.timing.holdSec).toBe(3);

		expect(getDaySchedule(a6w!, 1)).toEqual({ day: 1, sets: 1, reps: 6 });
		expect(getDaySchedule(a6w!, 42)).toEqual({ day: 42, sets: 3, reps: 24 });

		// Verify monotonic non-decreasing volume across all 42 days
		let prevVolume = 0;
		for (let d = 1; d <= 42; d++) {
			const sched = getDaySchedule(a6w!, d);
			expect(sched.day).toBe(d);
			const volume = sched.sets * sched.reps;
			expect(volume).toBeGreaterThanOrEqual(prevVolume);
			prevVolume = volume;
		}
	});

	it('has all 12 exercises for the Scientific 7-Minute Workout', () => {
		const sevenMin = getProgramBySlug('7-minute-workout');
		expect(sevenMin).toBeDefined();
		expect(sevenMin!.exercises).toHaveLength(12);
		expect(sevenMin!.timing.workSec).toBe(30);
		expect(sevenMin!.timing.restBetweenExercisesSec).toBe(10);
		expect(estimateSessionMinutes(sevenMin!, getDaySchedule(sevenMin!, 1))).toBe(8);
	});
});
