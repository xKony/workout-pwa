import type { ProgramProgress, UserPreferences, WorkoutSessionRecord } from './types';

const DB_NAME = 'workout-pwa-db';
const DB_VERSION = 1;
const STORE_PROGRESS = 'progress';
const STORE_SESSIONS = 'sessions';
const STORE_PREFS = 'preferences';
const PREFS_KEY = 'user';

export const DEFAULT_PREFERENCES: UserPreferences = {
	audioMode: 'beeps',
	hapticsEnabled: true,
	theme: 'light',
	countdownSec: 5,
	hiitWorkSec: 20,
	hiitRestSec: 10,
	hiitRounds: 8
};

const memoryProgress = new Map<string, ProgramProgress>();
const memorySessions: WorkoutSessionRecord[] = [];
let memoryPrefs: UserPreferences = { ...DEFAULT_PREFERENCES };

function hasIndexedDB(): boolean {
	return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);
		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(STORE_PROGRESS)) {
				db.createObjectStore(STORE_PROGRESS, { keyPath: 'programId' });
			}
			if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
				const sessions = db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
				sessions.createIndex('programId', 'programId', { unique: false });
			}
			if (!db.objectStoreNames.contains(STORE_PREFS)) {
				db.createObjectStore(STORE_PREFS);
			}
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

function emptyProgress(programId: string): ProgramProgress {
	return {
		programId,
		completedDays: [],
		currentStreak: 0,
		bestStreak: 0,
		lastCompletedDate: null
	};
}

function todayIsoDate(): string {
	return new Date().toISOString().slice(0, 10);
}

function daysBetweenIso(a: string, b: string): number {
	const d1 = new Date(`${a}T00:00:00Z`).getTime();
	const d2 = new Date(`${b}T00:00:00Z`).getTime();
	return Math.round((d2 - d1) / 86_400_000);
}

export async function getProgramProgress(programId: string): Promise<ProgramProgress> {
	if (!hasIndexedDB()) {
		return memoryProgress.get(programId) ?? emptyProgress(programId);
	}
	try {
		const db = await openDb();
		return await new Promise((resolve, reject) => {
			const tx = db.transaction(STORE_PROGRESS, 'readonly');
			const req = tx.objectStore(STORE_PROGRESS).get(programId);
			req.onsuccess = () => resolve((req.result as ProgramProgress | undefined) ?? emptyProgress(programId));
			req.onerror = () => reject(req.error);
		});
	} catch {
		return memoryProgress.get(programId) ?? emptyProgress(programId);
	}
}

export async function getAllProgress(): Promise<Record<string, ProgramProgress>> {
	if (!hasIndexedDB()) {
		return Object.fromEntries(memoryProgress.entries());
	}
	try {
		const db = await openDb();
		return await new Promise((resolve, reject) => {
			const tx = db.transaction(STORE_PROGRESS, 'readonly');
			const req = tx.objectStore(STORE_PROGRESS).getAll();
			req.onsuccess = () => {
				const map: Record<string, ProgramProgress> = {};
				for (const item of (req.result as ProgramProgress[]) ?? []) {
					map[item.programId] = item;
				}
				resolve(map);
			};
			req.onerror = () => reject(req.error);
		});
	} catch {
		return Object.fromEntries(memoryProgress.entries());
	}
}

export async function recordCompletedWorkout(
	programId: string,
	day: number,
	durationSec: number,
	completedReps: number
): Promise<ProgramProgress> {
	const prev = await getProgramProgress(programId);
	const today = todayIsoDate();
	const completedSet = new Set(prev.completedDays);
	completedSet.add(day);

	let currentStreak = prev.currentStreak;
	if (!prev.lastCompletedDate) {
		currentStreak = 1;
	} else {
		const delta = daysBetweenIso(prev.lastCompletedDate, today);
		if (delta === 0) {
			currentStreak = Math.max(1, prev.currentStreak);
		} else if (delta === 1) {
			currentStreak = prev.currentStreak + 1;
		} else {
			currentStreak = 1;
		}
	}

	const next: ProgramProgress = {
		programId,
		completedDays: Array.from(completedSet).sort((a, b) => a - b),
		currentStreak,
		bestStreak: Math.max(prev.bestStreak, currentStreak),
		lastCompletedDate: today
	};

	const session: WorkoutSessionRecord = {
		id: `${programId}-${day}-${Date.now()}`,
		programId,
		day,
		completedAt: new Date().toISOString(),
		durationSec: Math.round(durationSec),
		completedReps
	};

	memoryProgress.set(programId, next);
	memorySessions.push(session);

	if (!hasIndexedDB()) return next;

	try {
		const db = await openDb();
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction([STORE_PROGRESS, STORE_SESSIONS], 'readwrite');
			tx.objectStore(STORE_PROGRESS).put(next);
			tx.objectStore(STORE_SESSIONS).put(session);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
	} catch {
		// Fall back silently to memory store
	}

	return next;
}

export async function resetProgramProgress(programId: string): Promise<ProgramProgress> {
	const fresh = emptyProgress(programId);
	memoryProgress.set(programId, fresh);
	if (!hasIndexedDB()) return fresh;

	try {
		const db = await openDb();
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE_PROGRESS, 'readwrite');
			tx.objectStore(STORE_PROGRESS).delete(programId);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
	} catch {
		// ignore
	}
	return fresh;
}

export async function getPreferences(): Promise<UserPreferences> {
	if (!hasIndexedDB()) return { ...memoryPrefs };
	try {
		const db = await openDb();
		return await new Promise((resolve, reject) => {
			const tx = db.transaction(STORE_PREFS, 'readonly');
			const req = tx.objectStore(STORE_PREFS).get(PREFS_KEY);
			req.onsuccess = () =>
				resolve({
					...DEFAULT_PREFERENCES,
					...((req.result as Partial<UserPreferences> | undefined) ?? {})
				});
			req.onerror = () => reject(req.error);
		});
	} catch {
		return { ...memoryPrefs };
	}
}

export async function savePreferences(partial: Partial<UserPreferences>): Promise<UserPreferences> {
	const current = await getPreferences();
	const next: UserPreferences = { ...current, ...partial };
	memoryPrefs = next;

	if (!hasIndexedDB()) return next;

	try {
		const db = await openDb();
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE_PREFS, 'readwrite');
			tx.objectStore(STORE_PREFS).put(next, PREFS_KEY);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
	} catch {
		// ignore
	}
	return next;
}
