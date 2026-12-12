import type { AudioMode, EngineEvent } from './types';

export interface SpeechUtteranceLike {
	text: string;
	lang: string;
	rate: number;
	pitch: number;
	volume: number;
	voice: SpeechSynthesisVoice | null;
	onend: (() => void) | null;
	onerror: (() => void) | null;
}

export interface SpeechBackend {
	readonly speaking: boolean;
	readonly pending: boolean;
	speak: (utterance: SpeechUtteranceLike) => void;
	cancel: () => void;
	getVoices: () => SpeechSynthesisVoice[];
	createUtterance: (text: string) => SpeechUtteranceLike;
}

function createBrowserSpeechBackend(): SpeechBackend | null {
	if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
	const synth = window.speechSynthesis;
	return {
		get speaking() {
			return synth.speaking;
		},
		get pending() {
			return synth.pending;
		},
		speak: (u) => synth.speak(u as unknown as SpeechSynthesisUtterance),
		cancel: () => synth.cancel(),
		getVoices: () => {
			try {
				return synth.getVoices();
			} catch {
				return [];
			}
		},
		createUtterance: (text) => new SpeechSynthesisUtterance(text) as unknown as SpeechUtteranceLike
	};
}

/**
 * Zero-asset WebAudio tone synthesizer + reliable offline-friendly Web Speech pacer.
 *
 * Fixes the common Web Speech API cutoff bugs across iOS Safari, Chrome, and Edge:
 * 1. Prefers local OS voices (`localService === true`) to avoid 500–1000ms network TTS lag.
 * 2. Never calls `cancel()` when idle, and delays 30ms after a forced `cancel()` so the
 *    OS speech daemon doesn't swallow the newly queued utterance.
 * 3. Holds a strong reference to `activeUtterance` until `onend`/`onerror` so GC never
 *    abruptly truncates speech mid-sentence.
 * 4. Avoids interrupting an in-progress exercise announcement with a low-priority countdown tick.
 */
export class AudioPacer {
	private ctx: AudioContext | null = null;
	private speech: SpeechBackend | null;
	private preferredVoice: SpeechSynthesisVoice | null = null;
	private activeUtterance: SpeechUtteranceLike | null = null;
	private pendingSpeakTimer: ReturnType<typeof setTimeout> | null = null;
	private speechUnlocked = false;

	constructor(speechBackend?: SpeechBackend | null) {
		this.speech = speechBackend === undefined ? createBrowserSpeechBackend() : speechBackend;
		this.bindVoicesChanged();
	}

	public unlock(unlockSpeech = false): void {
		if (typeof window === 'undefined') return;
		const AudioCtx =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (AudioCtx) {
			if (!this.ctx) {
				this.ctx = new AudioCtx();
			}
			if (this.ctx.state === 'suspended') {
				void this.ctx.resume();
			}

			// Silent 1-sample buffer unlocks iOS Safari WebAudio synchronously inside user gesture
			try {
				const buffer = this.ctx.createBuffer(1, 1, 22050);
				const source = this.ctx.createBufferSource();
				source.buffer = buffer;
				source.connect(this.ctx.destination);
				source.start(0);
			} catch {
				// Ignore unlock quirks
			}
		}

		if (unlockSpeech && this.speech && !this.speechUnlocked) {
			this.speechUnlocked = true;
			this.refreshVoice();
			// Prime iOS Safari SpeechSynthesis inside the tap gesture without producing sound
			try {
				const prime = this.speech.createUtterance(' ');
				prime.volume = 0;
				prime.rate = 10;
				this.speech.speak(prime);
			} catch {
				// Ignore unlock quirks
			}
		}
	}

	public playTone(
		freq: number,
		durationSec = 0.12,
		wave: OscillatorType = 'sine',
		volume = 0.16,
		delaySec = 0
	): void {
		if (!this.ctx || this.ctx.state === 'closed') return;
		if (this.ctx.state === 'suspended') {
			void this.ctx.resume();
		}

		try {
			const now = this.ctx.currentTime + delaySec;
			const osc = this.ctx.createOscillator();
			const gain = this.ctx.createGain();

			osc.type = wave;
			osc.frequency.setValueAtTime(freq, now);

			gain.gain.setValueAtTime(0.0001, now);
			gain.gain.linearRampToValueAtTime(volume, now + 0.01);
			gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

			osc.connect(gain);
			gain.connect(this.ctx.destination);

			osc.start(now);
			osc.stop(now + durationSec + 0.02);
		} catch {
			// Ignore audio scheduling errors
		}
	}

	/**
	 * Speaks a cue cleanly without getting swallowed or abruptly cutting off announcements.
	 * - `priority: 'low'` (e.g. countdown ticks 3, 2, 1): skips if another cue is still speaking.
	 * - `priority: 'normal'` (e.g. Lift, 1, 2, 3, Lower): speaks immediately when idle, or waits briefly.
	 * - `priority: 'high'` (e.g. Workout complete, Rest): cleanly interrupts any previous speech.
	 */
	public speak(text: string, priority: 'low' | 'normal' | 'high' = 'normal'): void {
		if (!this.speech) return;
		const clean = text.trim();
		if (!clean) return;

		const isBusy = Boolean(this.activeUtterance) || this.speech.speaking || this.speech.pending;

		if (priority === 'low' && isBusy) {
			// Never chop off "Single Knee Raise" mid-sentence just to say "3"
			return;
		}

		this.clearPendingSpeak();

		const dispatch = () => {
			if (!this.speech) return;
			try {
				const utterance = this.speech.createUtterance(clean);
				utterance.lang = 'en-US';
				utterance.rate = clean.length <= 6 ? 1.12 : 1.04;
				utterance.pitch = 1.0;
				utterance.volume = 1.0;

				const voice = this.getPreferredVoice();
				if (voice) {
					utterance.voice = voice;
				}

				// Retain strong reference so browser GC cannot truncate speech mid-word
				this.activeUtterance = utterance;
				utterance.onend = () => {
					if (this.activeUtterance === utterance) {
						this.activeUtterance = null;
					}
				};
				utterance.onerror = () => {
					if (this.activeUtterance === utterance) {
						this.activeUtterance = null;
					}
				};

				this.speech.speak(utterance);
			} catch {
				this.activeUtterance = null;
			}
		};

		if (isBusy) {
			try {
				this.speech.cancel();
			} catch {
				// ignore
			}
			this.activeUtterance = null;
			// Small settle delay prevents Chromium/Safari from cancelling the new utterance
			this.pendingSpeakTimer = setTimeout(() => {
				this.pendingSpeakTimer = null;
				dispatch();
			}, 35);
		} else {
			dispatch();
		}
	}

	public stopSpeech(): void {
		this.clearPendingSpeak();
		this.activeUtterance = null;
		if (!this.speech) return;
		if (this.speech.speaking || this.speech.pending) {
			try {
				this.speech.cancel();
			} catch {
				// ignore
			}
		}
	}

	public handleEvent(event: EngineEvent, mode: AudioMode): void {
		if (mode === 'mute') return;
		const useBeeps = mode === 'beeps' || mode === 'both';
		const useVoice = mode === 'voice' || mode === 'both';

		if (event.type === 'HOLD_TICK') {
			if (useBeeps) {
				const pitch = 720 + event.count * 65;
				this.playTone(pitch, 0.09, 'triangle', 0.13);
			}
			if (useVoice) {
				this.speak(String(event.count), 'normal');
			}
			return;
		}

		if (event.type === 'COUNTDOWN_TICK') {
			if (useBeeps) {
				this.playTone(480, 0.08, 'sine', 0.11);
			}
			if (useVoice && event.snapshot.phase === 'COUNTDOWN') {
				this.speak(String(event.remainingSec), 'low');
			}
			return;
		}

		if (event.type === 'PHASE_CHANGE') {
			switch (event.phase) {
				case 'COUNTDOWN':
					if (useBeeps) this.playTone(440, 0.12, 'sine', 0.14);
					if (useVoice) this.speak(event.snapshot.currentExercise.name, 'high');
					break;
				case 'REP_UP':
					if (useBeeps) this.playTone(620, 0.12, 'sine', 0.15);
					if (useVoice) this.speak('Lift', 'normal');
					break;
				case 'WORK':
					if (useBeeps) {
						this.playTone(660, 0.1, 'sine', 0.15, 0);
						this.playTone(880, 0.16, 'sine', 0.16, 0.11);
					}
					if (useVoice) this.speak(`Go. ${event.snapshot.currentExercise.name}`, 'high');
					break;
				case 'REP_DOWN':
					if (useBeeps) this.playTone(415, 0.12, 'sine', 0.14);
					if (useVoice) this.speak('Lower', 'normal');
					break;
				case 'REST':
				case 'SET_REST':
					if (useBeeps) {
						this.playTone(440, 0.1, 'sine', 0.13, 0);
						this.playTone(330, 0.18, 'sine', 0.13, 0.11);
					}
					if (useVoice) {
						const next = event.snapshot.nextExercise?.name;
						this.speak(next ? `Rest. Next, ${next}` : 'Rest', 'high');
					}
					break;
				case 'PAUSED':
					this.stopSpeech();
					break;
				case 'SUMMARY':
					if (useBeeps) {
						this.playTone(523.25, 0.11, 'sine', 0.15, 0);
						this.playTone(659.25, 0.11, 'sine', 0.15, 0.12);
						this.playTone(783.99, 0.24, 'sine', 0.17, 0.24);
					}
					if (useVoice) this.speak('Workout complete.', 'high');
					break;
			}
		}
	}

	public dispose(): void {
		this.stopSpeech();
	}

	private clearPendingSpeak(): void {
		if (this.pendingSpeakTimer !== null) {
			clearTimeout(this.pendingSpeakTimer);
			this.pendingSpeakTimer = null;
		}
	}

	private bindVoicesChanged(): void {
		if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
		this.refreshVoice();
		try {
			window.speechSynthesis.addEventListener?.('voiceschanged', () => this.refreshVoice());
		} catch {
			// ignore
		}
	}

	private refreshVoice(): void {
		if (!this.speech) return;
		const voices = this.speech.getVoices();
		if (voices.length === 0) return;

		// Strongly prefer local OS English voices (zero network latency, works 100% offline)
		const localEnUs = voices.find((v) => v.localService && v.lang.toLowerCase() === 'en-us');
		const localEn = voices.find((v) => v.localService && v.lang.toLowerCase().startsWith('en'));
		const anyEnUs = voices.find((v) => v.lang.toLowerCase() === 'en-us');
		const anyEn = voices.find((v) => v.lang.toLowerCase().startsWith('en'));

		this.preferredVoice = localEnUs ?? localEn ?? anyEnUs ?? anyEn ?? null;
	}

	private getPreferredVoice(): SpeechSynthesisVoice | null {
		if (!this.preferredVoice) {
			this.refreshVoice();
		}
		return this.preferredVoice;
	}
}
