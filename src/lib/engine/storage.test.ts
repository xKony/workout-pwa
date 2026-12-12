import { describe, expect, it } from 'vitest';
import {
	exportBackupCode,
	getAllProgress,
	getProgramProgress,
	importBackupCode,
	recordCompletedWorkout,
	resetAllProgress,
	resetProgramProgress
} from './storage';

describe('Backup & Restore progress code', () => {
	it('round-trips completed days and streaks through a portable W1 backup code', async () => {
		await resetProgramProgress('a6w');
		await recordCompletedWorkout('a6w', 1, 240, 36);
		await recordCompletedWorkout('a6w', 2, 300, 72);

		const code = await exportBackupCode();
		expect(code.startsWith('W1:')).toBe(true);

		await resetProgramProgress('a6w');
		expect((await getProgramProgress('a6w')).completedDays).toEqual([]);

		const ok = await importBackupCode(code);
		expect(ok).toBe(true);

		const restored = await getProgramProgress('a6w');
		expect(restored.completedDays).toEqual([1, 2]);
		expect(restored.currentStreak).toBeGreaterThanOrEqual(1);
	});

	it('rejects malformed backup codes gracefully', async () => {
		expect(await importBackupCode('invalid-code')).toBe(false);
		expect(await importBackupCode('W1:not-valid-base64!!!')).toBe(false);
	});

	it('atomically clears all programs on resetAllProgress', async () => {
		await recordCompletedWorkout('a6w', 1, 200, 36);
		await recordCompletedWorkout('7-minute-workout', 1, 420, 12);
		await resetAllProgress();

		const all = await getAllProgress();
		expect(Object.keys(all)).toHaveLength(0);
		expect((await getProgramProgress('a6w')).completedDays).toEqual([]);
	});
});
