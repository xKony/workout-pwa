export type ProgramMode = 'rep-hold' | 'interval';

export type SvgPoseId =
	| 'a6w-ex1'
	| 'a6w-ex2'
	| 'a6w-ex3'
	| 'a6w-ex4'
	| 'a6w-ex5'
	| 'a6w-ex6'
	| 'jumping-jacks'
	| 'wall-sit'
	| 'pushup'
	| 'crunch'
	| 'step-up'
	| 'squat'
	| 'tricep-dip'
	| 'plank'
	| 'high-knees'
	| 'lunge'
	| 'side-plank';

export interface ExerciseDef {
	id: string;
	name: string;
	cue: string;
	svg: SvgPoseId;
	bilateral?: boolean;
}

export interface DaySchedule {
	day: number;
	sets: number;
	reps: number;
	workSec?: number;
	restSec?: number;
	restBetweenSetsSec?: number;
}

export interface ProgramTiming {
	countdownSec: number;
	repUpSec?: number;
	holdSec?: number;
	repDownSec?: number;
	workSec?: number;
	restBetweenExercisesSec: number;
	restBetweenSetsSec: number;
}

export interface ProgramConfig {
	id: string;
	slug: string;
	name: string;
	shortName: string;
	badge: string;
	tagline: string;
	description: string;
	mode: ProgramMode;
	customizable?: boolean;
	timing: ProgramTiming;
	exercises: ExerciseDef[];
	schedule: DaySchedule[];
	seo: {
		title: string;
		description: string;
		keywords: string[];
	};
	faq: Array<{ q: string; a: string }>;
}

export type ActivePhase =
	| 'COUNTDOWN'
	| 'REP_UP'
	| 'HOLD'
	| 'REP_DOWN'
	| 'WORK'
	| 'REST'
	| 'SET_REST';

export type PlayerPhase = 'IDLE' | ActivePhase | 'PAUSED' | 'SUMMARY';

export type AudioMode = 'beeps' | 'voice' | 'both' | 'mute';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface WorkoutSessionConfig {
	program: ProgramConfig;
	day: number;
	sets: number;
	reps: number;
	timing: ProgramTiming;
}

export interface EngineSnapshot {
	phaseId: number;
	phase: PlayerPhase;
	previousPhase: ActivePhase | null;
	day: number;
	setIndex: number; // 1-based
	totalSets: number;
	exerciseIndex: number; // 0-based
	totalExercises: number;
	repIndex: number; // 1-based
	totalReps: number;
	phaseRemainingMs: number;
	phaseDurationMs: number;
	displaySeconds: number;
	elapsedMs: number;
	completedReps: number;
	currentExercise: ExerciseDef;
	nextExercise: ExerciseDef | null;
}

export type EngineEvent =
	| { type: 'PHASE_CHANGE'; phase: PlayerPhase; snapshot: EngineSnapshot }
	| { type: 'HOLD_TICK'; count: number; total: number; snapshot: EngineSnapshot }
	| { type: 'COUNTDOWN_TICK'; remainingSec: number; snapshot: EngineSnapshot }
	| { type: 'TICK'; snapshot: EngineSnapshot }
	| { type: 'COMPLETE'; snapshot: EngineSnapshot };

export interface WorkoutSessionRecord {
	id: string;
	programId: string;
	day: number;
	completedAt: string;
	durationSec: number;
	completedReps: number;
}

export interface ProgramProgress {
	programId: string;
	completedDays: number[];
	currentStreak: number;
	bestStreak: number;
	lastCompletedDate: string | null;
}

export interface UserPreferences {
	audioMode: AudioMode;
	hapticsEnabled: boolean;
	theme: ThemePreference;
	countdownSec: number;
	hiitWorkSec: number;
	hiitRestSec: number;
	hiitRounds: number;
	onboardingComplete: boolean;
	preferredPrograms: string[];
	reminderTime: string;
}
