import type { ProgramProgress, UserPreferences, WorkoutSessionRecord } from './types';

const DB_NAME = 'workout-pwa-db';
const DB_VERSION = 1;
const STORE_PROGRESS = 'progress';
const STORE_SESSIONS = 'sessions';
const STORE_PREFS = 'preferences';
const PREFS_KEY = 'user';
const MIRROR_KEY = 'workouts-mirror-v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
	audioMode: 'beeps',
	hapticsEnabled: true,
	theme: 'light',
	countdownSec: 5,
	hiitWorkSec: 20,
	hiitRestSec: 10,
	hiitRounds: 8,
	onboardingComplete: false,
	preferredPrograms: [],
	reminderTime: '08:00'
};

interface MirrorSnapshot {
	v: 1;
	progress: Record<string, ProgramProgress>;
	preferences: UserPreferences;
}

const memoryProgress = new Map<string, ProgramProgress>();
const memorySessions: WorkoutSessionRecord[] = [];
let memoryPrefs: UserPreferences = { ...DEFAULT_PREFERENCES };

function hasIndexedDB(): boolean {
	return typeof indexedDB !== 'undefined';
}

function hasLocalStorage(): boolean {
	return typeof localStorage !== 'undefined';
}

function readMirror(): MirrorSnapshot | null {
	if (!hasLocalStorage()) return null;
	try {
		const raw = localStorage.getItem(MIRROR_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw) as Partial<MirrorSnapshot>;
		if (parsed && parsed.v === 1 && parsed.progress && parsed.preferences) {
			return {
				v: 1,
				progress: parsed.progress,
				preferences: { ...DEFAULT_PREFERENCES, ...parsed.preferences }
			};
		}
	} catch {
		// ignore corrupt mirror
	}
	return null;
}

function writeMirror(progressMap: Record<string, ProgramProgress>, prefs: UserPreferences): void {
	if (!hasLocalStorage()) return;
	try {
		const payload: MirrorSnapshot = {
			v: 1,
			progress: progressMap,
			preferences: prefs
		};
		localStorage.setItem(MIRROR_KEY, JSON.stringify(payload));
	} catch {
		// ignore quota errors
	}
}

/**
 * Quietly asks the browser to mark local storage as persistent so Safari/Chrome
 * avoid automatic cache eviction when storage pressure occurs.
 */
export async function requestPersistentStorage(): Promise<boolean> {
	if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
		return false;
	}
	try {
		const already = await navigator.storage.persisted?.();
		if (already) return true;
		return await navigator.storage.persist();
	} catch {
		return false;
	}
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
	const mirror = readMirror();
	if (!hasIndexedDB()) {
		return memoryProgress.get(programId) ?? mirror?.progress[programId] ?? emptyProgress(programId);
	}
	try {
		const db = await openDb();
		const result = await new Promise<ProgramProgress | undefined>((resolve, reject) => {
			const tx = db.transaction(STORE_PROGRESS, 'readonly');
			const req = tx.objectStore(STORE_PROGRESS).get(programId);
			req.onsuccess = () => resolve(req.result as ProgramProgress | undefined);
			req.onerror = () => reject(req.error);
		});
		return result ?? mirror?.progress[programId] ?? emptyProgress(programId);
	} catch {
		return memoryProgress.get(programId) ?? mirror?.progress[programId] ?? emptyProgress(programId);
	}
}

export async function getAllProgress(): Promise<Record<string, ProgramProgress>> {
	const mirror = readMirror();
	if (!hasIndexedDB()) {
		return {
			...(mirror?.progress ?? {}),
			...Object.fromEntries(memoryProgress.entries())
		};
	}
	try {
		const db = await openDb();
		const map = await new Promise<Record<string, ProgramProgress>>((resolve, reject) => {
			const tx = db.transaction(STORE_PROGRESS, 'readonly');
			const req = tx.objectStore(STORE_PROGRESS).getAll();
			req.onsuccess = () => {
				const out: Record<string, ProgramProgress> = {};
				for (const item of (req.result as ProgramProgress[]) ?? []) {
					out[item.programId] = item;
				}
				resolve(out);
			};
			req.onerror = () => reject(req.error);
		});
		if (Object.keys(map).length === 0 && mirror?.progress) {
			return { ...mirror.progress };
		}
		return map;
	} catch {
		return {
			...(mirror?.progress ?? {}),
			...Object.fromEntries(memoryProgress.entries())
		};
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

	const allProgress = await getAllProgress();
	allProgress[programId] = next;
	const prefs = await getPreferences();
	writeMirror(allProgress, prefs);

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
		// Mirror already persisted in localStorage
	}

	return next;
}

export async function resetProgramProgress(programId: string): Promise<ProgramProgress> {
	const fresh = emptyProgress(programId);
	memoryProgress.set(programId, fresh);

	const allProgress = await getAllProgress();
	delete allProgress[programId];
	const prefs = await getPreferences();
	writeMirror(allProgress, prefs);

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

/**
 * Atomically clears all program progress across memory, localStorage mirror, and IndexedDB
 * without racing concurrent per-program mirror writes.
 */
export async function resetAllProgress(): Promise<void> {
	memoryProgress.clear();
	memorySessions.length = 0;

	const prefs = await getPreferences();
	writeMirror({}, prefs);

	if (!hasIndexedDB()) return;

	try {
		const db = await openDb();
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction([STORE_PROGRESS, STORE_SESSIONS], 'readwrite');
			tx.objectStore(STORE_PROGRESS).clear();
			tx.objectStore(STORE_SESSIONS).clear();
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
	} catch {
		// ignore
	}
}

export async function getPreferences(): Promise<UserPreferences> {
	const mirror = readMirror();
	if (!hasIndexedDB()) {
		return { ...DEFAULT_PREFERENCES, ...(mirror?.preferences ?? {}), ...memoryPrefs };
	}
	try {
		const db = await openDb();
		const stored = await new Promise<Partial<UserPreferences> | undefined>((resolve, reject) => {
			const tx = db.transaction(STORE_PREFS, 'readonly');
			const req = tx.objectStore(STORE_PREFS).get(PREFS_KEY);
			req.onsuccess = () => resolve(req.result as Partial<UserPreferences> | undefined);
			req.onerror = () => reject(req.error);
		});
		return {
			...DEFAULT_PREFERENCES,
			...(mirror?.preferences ?? {}),
			...(stored ?? {})
		};
	} catch {
		return { ...DEFAULT_PREFERENCES, ...(mirror?.preferences ?? {}), ...memoryPrefs };
	}
}

export async function savePreferences(partial: Partial<UserPreferences>): Promise<UserPreferences> {
	const current = await getPreferences();
	const next: UserPreferences = { ...current, ...partial };
	memoryPrefs = next;

	const allProgress = await getAllProgress();
	writeMirror(allProgress, next);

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
		// Mirror already persisted in localStorage
	}
	return next;
}

function encodeBase64Url(str: string): string {
	const bytes = new TextEncoder().encode(str);
	let binary = '';
	for (const b of bytes) binary += String.fromCharCode(b);
	return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64Url(encoded: string): string {
	const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
	const padLen = (4 - (padded.length % 4)) % 4;
	const binary = atob(padded + '='.repeat(padLen));
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	return new TextDecoder().decode(bytes);
}

/**
 * Generates a compact, offline-portable backup string (e.g. for Apple Notes or switching phones).
 */
export async function exportBackupCode(): Promise<string> {
	const [progress, preferences] = await Promise.all([getAllProgress(), getPreferences()]);
	const compact: Record<string, { d: number[]; s: number; b: number; l: string | null }> = {};
	for (const [id, p] of Object.entries(progress)) {
		if (p.completedDays.length > 0) {
			compact[id] = {
				d: p.completedDays,
				s: p.currentStreak,
				b: p.bestStreak,
				l: p.lastCompletedDate
			};
		}
	}
	const payload = {
		v: 1,
		p: compact,
		r: preferences.reminderTime,
		t: preferences.theme
	};
	return `W1:${encodeBase64Url(JSON.stringify(payload))}`;
}

/**
 * Restores progress and basic preferences from a backup code created by `exportBackupCode()`.
 */
export async function importBackupCode(rawCode: string): Promise<boolean> {
	const trimmed = rawCode.trim();
	if (!trimmed.startsWith('W1:')) return false;

	try {
		const json = decodeBase64Url(trimmed.slice(3));
		const parsed = JSON.parse(json) as {
			v?: number;
			p?: Record<string, { d: number[]; s: number; b: number; l: string | null }>;
			r?: string;
			t?: UserPreferences['theme'];
		};
		if (parsed.v !== 1 || !parsed.p || typeof parsed.p !== 'object') return false;

		const restoredMap: Record<string, ProgramProgress> = {};
		for (const [programId, entry] of Object.entries(parsed.p)) {
			if (!Array.isArray(entry.d)) continue;
			const days = entry.d
				.filter((n) => typeof n === 'number' && Number.isInteger(n) && n >= 1)
				.sort((a, b) => a - b);
			const prog: ProgramProgress = {
				programId,
				completedDays: Array.from(new Set(days)),
				currentStreak: typeof entry.s === 'number' ? Math.max(0, entry.s) : 0,
				bestStreak: typeof entry.b === 'number' ? Math.max(0, entry.b) : 0,
				lastCompletedDate: typeof entry.l === 'string' ? entry.l : null
			};
			restoredMap[programId] = prog;
			memoryProgress.set(programId, prog);
		}

		const nextPrefs = await savePreferences({
			onboardingComplete: true,
			...(typeof parsed.r === 'string' ? { reminderTime: parsed.r } : {}),
			...(parsed.t === 'light' || parsed.t === 'dark' || parsed.t === 'system'
				? { theme: parsed.t }
				: {})
		});

		writeMirror(restoredMap, nextPrefs);

		if (hasIndexedDB()) {
			const db = await openDb();
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction(STORE_PROGRESS, 'readwrite');
				const store = tx.objectStore(STORE_PROGRESS);
				for (const prog of Object.values(restoredMap)) {
					store.put(prog);
				}
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
		}

		return true;
	} catch {
		return false;
	}
}
