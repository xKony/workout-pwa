import { describe, expect, it, vi } from 'vitest';
import { AudioPacer, type SpeechBackend, type SpeechUtteranceLike } from './audio';
import type { EngineSnapshot } from './types';

function createMockSpeech() {
	let speaking = false;
	let pending = false;
	const spoken: string[] = [];
	const utterances: SpeechUtteranceLike[] = [];
	let cancelCount = 0;

	const backend: SpeechBackend = {
		get speaking() {
			return speaking;
		},
		get pending() {
			return pending;
		},
		speak(u) {
			if (speaking) {
				pending = true;
			} else {
				speaking = true;
			}
			spoken.push(u.text);
			utterances.push(u);
		},
		cancel() {
			cancelCount++;
			speaking = false;
			pending = false;
		},
		getVoices() {
			return [
				{ name: 'Remote Cloud', lang: 'en-US', localService: false } as SpeechSynthesisVoice,
				{ name: 'Samantha Local', lang: 'en-US', localService: true } as SpeechSynthesisVoice
			];
		},
		createUtterance(text) {
			return {
				text,
				lang: 'en-US',
				rate: 1,
				pitch: 1,
				volume: 1,
				voice: null,
				onend: null,
				onerror: null
			};
		}
	};

	function finishCurrent() {
		if (pending) {
			pending = false;
			speaking = true;
		} else {
			speaking = false;
		}
		const last = utterances[utterances.length - 1];
		last?.onend?.();
	}

	return {
		backend,
		spoken,
		utterances,
		getCancelCount: () => cancelCount,
		finishCurrent
	};
}

const dummySnapshot: EngineSnapshot = {
	phaseId: 1,
	phase: 'COUNTDOWN',
	previousPhase: null,
	day: 1,
	setIndex: 1,
	totalSets: 1,
	exerciseIndex: 0,
	totalExercises: 6,
	repIndex: 1,
	totalReps: 6,
	phaseRemainingMs: 5000,
	phaseDurationMs: 5000,
	displaySeconds: 5,
	elapsedMs: 0,
	completedReps: 0,
	currentExercise: { id: 'e1', name: 'Single Knee Raise', cue: '', svg: 'a6w-ex1' },
	nextExercise: { id: 'e2', name: 'Double Knee Raise', cue: '', svg: 'a6w-ex2' }
};

describe('AudioPacer speech reliability', () => {
	it('selects local OS English voice and never calls cancel() during normal rapid rep cues', () => {
		const mock = createMockSpeech();
		const pacer = new AudioPacer(mock.backend);

		// Simulate Lift still finishing its trailing silence when Hold "1" arrives
		pacer.handleEvent({ type: 'PHASE_CHANGE', phase: 'REP_UP', snapshot: dummySnapshot }, 'voice');
		pacer.handleEvent({ type: 'HOLD_TICK', count: 1, total: 3, snapshot: dummySnapshot }, 'voice');
		mock.finishCurrent();
		mock.finishCurrent();
		pacer.handleEvent({ type: 'HOLD_TICK', count: 2, total: 3, snapshot: dummySnapshot }, 'voice');
		mock.finishCurrent();
		pacer.handleEvent({ type: 'HOLD_TICK', count: 3, total: 3, snapshot: dummySnapshot }, 'voice');
		mock.finishCurrent();
		pacer.handleEvent({ type: 'PHASE_CHANGE', phase: 'REP_DOWN', snapshot: dummySnapshot }, 'voice');

		expect(mock.spoken).toEqual(['Lift', '1', '2', '3', 'Lower']);
		expect(mock.getCancelCount()).toBe(0);
		expect(mock.utterances[0].voice?.name).toBe('Samantha Local');
	});

	it('does not cut off an active exercise announcement with a low-priority countdown tick', () => {
		const mock = createMockSpeech();
		const pacer = new AudioPacer(mock.backend);

		pacer.handleEvent({ type: 'PHASE_CHANGE', phase: 'COUNTDOWN', snapshot: dummySnapshot }, 'voice');
		expect(mock.spoken).toEqual(['Single Knee Raise']);

		pacer.handleEvent(
			{ type: 'COUNTDOWN_TICK', remainingSec: 3, snapshot: dummySnapshot },
			'voice'
		);
		expect(mock.spoken).toEqual(['Single Knee Raise']);
		expect(mock.getCancelCount()).toBe(0);

		mock.finishCurrent();
		pacer.handleEvent(
			{ type: 'COUNTDOWN_TICK', remainingSec: 2, snapshot: dummySnapshot },
			'voice'
		);
		expect(mock.spoken).toEqual(['Single Knee Raise', '2']);
	});

	it('flushes with a 120ms settle delay on high-priority completion interrupt', () => {
		vi.useFakeTimers();
		const mock = createMockSpeech();
		const pacer = new AudioPacer(mock.backend);

		pacer.speak('Rest. Next, Double Knee Raise', 'high');
		expect(mock.spoken).toEqual(['Rest. Next, Double Knee Raise']);

		pacer.handleEvent({ type: 'PHASE_CHANGE', phase: 'SUMMARY', snapshot: dummySnapshot }, 'voice');
		expect(mock.getCancelCount()).toBe(1);
		expect(mock.spoken).toEqual(['Rest. Next, Double Knee Raise']);

		vi.advanceTimersByTime(130);
		expect(mock.spoken).toEqual(['Rest. Next, Double Knee Raise', 'Workout complete.']);
		vi.useRealTimers();
	});
});
