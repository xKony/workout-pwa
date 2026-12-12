import { describe, expect, it, vi } from 'vitest';
import { AudioPacer, type SpeechBackend, type SpeechUtteranceLike } from './audio';
import type { EngineSnapshot } from './types';

function createMockSpeech() {
	let speaking = false;
	const spoken: string[] = [];
	const utterances: SpeechUtteranceLike[] = [];
	let cancelCount = 0;

	const backend: SpeechBackend = {
		get speaking() {
			return speaking;
		},
		get pending() {
			return false;
		},
		speak(u) {
			speaking = true;
			spoken.push(u.text);
			utterances.push(u);
		},
		cancel() {
			cancelCount++;
			speaking = false;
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
		speaking = false;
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
	it('selects local OS English voice and does not call cancel() when idle', () => {
		const mock = createMockSpeech();
		const pacer = new AudioPacer(mock.backend);

		pacer.speak('Lift');
		expect(mock.spoken).toEqual(['Lift']);
		expect(mock.getCancelCount()).toBe(0);
		expect(mock.utterances[0].voice?.name).toBe('Samantha Local');
	});

	it('does not cut off an active exercise announcement with a low-priority countdown tick', () => {
		const mock = createMockSpeech();
		const pacer = new AudioPacer(mock.backend);

		// Exercise announcement begins
		pacer.handleEvent({ type: 'PHASE_CHANGE', phase: 'COUNTDOWN', snapshot: dummySnapshot }, 'voice');
		expect(mock.spoken).toEqual(['Single Knee Raise']);

		// Countdown tick "3" arrives while "Single Knee Raise" is still speaking -> skipped, not cut off!
		pacer.handleEvent(
			{ type: 'COUNTDOWN_TICK', remainingSec: 3, snapshot: dummySnapshot },
			'voice'
		);
		expect(mock.spoken).toEqual(['Single Knee Raise']);
		expect(mock.getCancelCount()).toBe(0);

		// Announcement finishes -> tick "2" speaks cleanly
		mock.finishCurrent();
		pacer.handleEvent(
			{ type: 'COUNTDOWN_TICK', remainingSec: 2, snapshot: dummySnapshot },
			'voice'
		);
		expect(mock.spoken).toEqual(['Single Knee Raise', '2']);
	});

	it('delays new utterance slightly after forced cancel on high-priority phase change', () => {
		vi.useFakeTimers();
		const mock = createMockSpeech();
		const pacer = new AudioPacer(mock.backend);

		pacer.speak('Rest. Next, Double Knee Raise', 'high');
		expect(mock.spoken).toEqual(['Rest. Next, Double Knee Raise']);

		// High priority completion interrupts while previous speech is still active
		pacer.handleEvent({ type: 'PHASE_CHANGE', phase: 'SUMMARY', snapshot: dummySnapshot }, 'voice');
		expect(mock.getCancelCount()).toBe(1);
		// Not called synchronously on same tick as cancel()!
		expect(mock.spoken).toEqual(['Rest. Next, Double Knee Raise']);

		vi.advanceTimersByTime(40);
		expect(mock.spoken).toEqual(['Rest. Next, Double Knee Raise', 'Workout complete.']);
		vi.useRealTimers();
	});
});
