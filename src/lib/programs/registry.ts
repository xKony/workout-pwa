import type { DaySchedule, ProgramConfig } from '$lib/engine/types';
import a6w from './a6w.json';
import sevenMinute from './7-minute-workout.json';
import hundredPushups from './100-pushups.json';
import hiitTimer from './hiit-timer.json';

export const PROGRAMS: ProgramConfig[] = [
	a6w as ProgramConfig,
	sevenMinute as ProgramConfig,
	hundredPushups as ProgramConfig,
	hiitTimer as ProgramConfig
];

export function getProgramBySlug(slug: string): ProgramConfig | undefined {
	return PROGRAMS.find((p) => p.slug === slug);
}

export function getDaySchedule(program: ProgramConfig, day: number): DaySchedule {
	const found = program.schedule.find((s) => s.day === day);
	return found ?? program.schedule[0];
}

export function estimateSessionMinutes(
	program: ProgramConfig,
	schedule: DaySchedule,
	overrideWorkSec?: number,
	overrideRestSec?: number,
	overrideSets?: number
): number {
	const sets = overrideSets ?? schedule.sets;
	const exCount = program.exercises.length;
	const t = program.timing;

	let totalSec = t.countdownSec;

	if (program.mode === 'rep-hold') {
		const singleRepSec = (t.repUpSec ?? 1.2) + (t.holdSec ?? 3) + (t.repDownSec ?? 1.2);
		const perExerciseSec = singleRepSec * schedule.reps;
		const perSetSec =
			exCount * perExerciseSec + Math.max(0, exCount - 1) * t.restBetweenExercisesSec;
		totalSec += sets * perSetSec + Math.max(0, sets - 1) * t.restBetweenSetsSec;
	} else {
		const workSec = overrideWorkSec ?? t.workSec ?? 30;
		const restSec = overrideRestSec ?? t.restBetweenExercisesSec;
		const setRestSec = overrideRestSec ?? t.restBetweenSetsSec;
		const perSetSec = exCount * workSec + Math.max(0, exCount - 1) * restSec;
		totalSec += sets * perSetSec + Math.max(0, sets - 1) * setRestSec;
	}

	return Math.max(1, Math.round(totalSec / 60));
}
