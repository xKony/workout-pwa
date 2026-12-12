import type { AudioMode, EngineEvent } from './types';

/**
 * Zero-asset WebAudio tone synthesizer + optional Web Speech API voice pacer.
 * Call `unlock()` synchronously inside a user tap handler so iOS Safari allows audio output.
 */
export class AudioPacer {
	private ctx: AudioContext | null = null;

	public unlock(): void {
		if (typeof window === 'undefined') return;
		const AudioCtx =
			window.AudioContext ||
			(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
		if (!AudioCtx) return;

		if (!this.ctx) {
			this.ctx = new AudioCtx();
		}
		if (this.ctx.state === 'suspended') {
			void this.ctx.resume();
		}

		// Play a silent 1-sample buffer to ensure iOS Safari unlocks playback immediately
		try {
			const buffer = this.ctx.createBuffer(1, 1, 22050);
			const source = this.ctx.createBufferSource();
			source.buffer = buffer;
			source.connect(this.ctx.destination);
			source.start(0);
		} catch {
			// Ignore unlock quirks in restricted browsers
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

	public speak(text: string): void {
		if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
		try {
			window.speechSynthesis.cancel();
			const utterance = new SpeechSynthesisUtterance(text);
			utterance.lang = 'en-US';
			utterance.rate = 1.08;
			utterance.pitch = 1.0;
			window.speechSynthesis.speak(utterance);
		} catch {
			// Speech synthesis unavailable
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
				this.speak(String(event.count));
			}
			return;
		}

		if (event.type === 'COUNTDOWN_TICK') {
			if (useBeeps) {
				this.playTone(480, 0.08, 'sine', 0.11);
			}
			if (useVoice && event.snapshot.phase === 'COUNTDOWN') {
				this.speak(String(event.remainingSec));
			}
			return;
		}

		if (event.type === 'PHASE_CHANGE') {
			switch (event.phase) {
				case 'COUNTDOWN':
					if (useBeeps) this.playTone(440, 0.12, 'sine', 0.14);
					if (useVoice) this.speak(`Get ready. ${event.snapshot.currentExercise.name}`);
					break;
				case 'REP_UP':
					if (useBeeps) this.playTone(620, 0.12, 'sine', 0.15);
					if (useVoice) this.speak('Up');
					break;
				case 'WORK':
					if (useBeeps) {
						this.playTone(660, 0.1, 'sine', 0.15, 0);
						this.playTone(880, 0.16, 'sine', 0.16, 0.11);
					}
					if (useVoice) this.speak(`Go. ${event.snapshot.currentExercise.name}`);
					break;
				case 'REP_DOWN':
					if (useBeeps) this.playTone(415, 0.12, 'sine', 0.14);
					if (useVoice) this.speak('Down');
					break;
				case 'REST':
				case 'SET_REST':
					if (useBeeps) {
						this.playTone(440, 0.1, 'sine', 0.13, 0);
						this.playTone(330, 0.18, 'sine', 0.13, 0.11);
					}
					if (useVoice) {
						const next = event.snapshot.nextExercise?.name;
						this.speak(next ? `Rest. Next up, ${next}` : 'Rest');
					}
					break;
				case 'SUMMARY':
					if (useBeeps) {
						this.playTone(523.25, 0.11, 'sine', 0.15, 0);
						this.playTone(659.25, 0.11, 'sine', 0.15, 0.12);
						this.playTone(783.99, 0.24, 'sine', 0.17, 0.24);
					}
					if (useVoice) this.speak('Workout complete. Great job!');
					break;
			}
		}
	}

	public dispose(): void {
		if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
			try {
				window.speechSynthesis.cancel();
			} catch {
				// ignore
			}
		}
	}
}
