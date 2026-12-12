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
 * Zero-asset WebAudio tone synthesizer + offline-friendly Web Speech pacer.
 *
 * Avoids OS speech daemon drops across Windows Chrome/Edge and iOS Safari:
 * 1. Never calls `cancel()` during normal rapid cues (`Lift`, `1`, `2`, `3`, `Lower`) —
 *    calling `cancel()` before `speak()` triggers an async flush in Windows SAPI / WebKit
 *    that randomly swallows the newly queued word.
 * 2. Caps pending queue depth to 1 so speech never falls behind the timer.
 * 3. Retains utterances in a GC-safe Set with a fallback timeout (never blocks scheduling).
 * 4. Prefers local OS English voices (`localService === true`) for minimal latency.
 */
export class AudioPacer {
	private ctx: AudioContext | null = null;
	private speech: SpeechBackend | null;
	private preferredVoice: SpeechSynthesisVoice | null = null;
	private retainedUtterances = new Set<SpeechUtteranceLike>();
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
	 * Speaks a cue without triggering the SAPI/WebKit `cancel() + speak()` drop bug.
	 * - `low`: skips if anything is currently speaking or queued (e.g. prep ticks 3, 2, 1).
	 * - `normal`: queues naturally without `cancel()`, skipping only if a cue is already pending.
	 * - `high`: used for major transitions (`Workout complete`, `Rest`); only cancels if busy
	 *   and waits 120ms for the OS daemon to flush before speaking.
	 */
	public speak(text: string, priority: 'low' | 'normal' | 'high' = 'normal'): void {
		if (!this.speech) return;
		const clean = text.trim();
		if (!clean) return;

		const isSpeaking = this.speech.speaking;
		const isPending = this.speech.pending;

		if (priority === 'low' && (isSpeaking || isPending)) {
			return;
		}

		if (priority === 'normal' && isPending) {
			// Prevent backlog without calling cancel()
			return;
		}

		const enqueue = () => {
			if (!this.speech) return;
			try {
				const utterance = this.speech.createUtterance(clean);
				utterance.lang = 'en-US';
				utterance.rate = clean.length <= 6 ? 1.2 : 1.06;
				utterance.pitch = 1.0;
				utterance.volume = 1.0;

				const voice = this.getPreferredVoice();
				if (voice) {
					utterance.voice = voice;
				}

				// Keep strong reference until done (with 4s safety cleanup so it never leaks)
				this.retainedUtterances.add(utterance);
				const release = () => {
					this.retainedUtterances.delete(utterance);
				};
				const safetyTimer = setTimeout(release, 4000);
				utterance.onend = () => {
					clearTimeout(safetyTimer);
					release();
				};
				utterance.onerror = () => {
					clearTimeout(safetyTimer);
					release();
				};

				this.speech.speak(utterance);
			} catch {
				// Speech synthesis unavailable
			}
		};

		if (priority === 'high' && (isSpeaking || isPending)) {
			this.clearPendingSpeak();
			try {
				this.speech.cancel();
			} catch {
				// ignore
			}
			this.retainedUtterances.clear();
			this.pendingSpeakTimer = setTimeout(() => {
				this.pendingSpeakTimer = null;
				enqueue();
			}, 120);
		} else {
			enqueue();
		}
	}

	public stopSpeech(): void {
		this.clearPendingSpeak();
		this.retainedUtterances.clear();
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
