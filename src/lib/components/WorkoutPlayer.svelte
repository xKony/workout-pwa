<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type {
		AudioMode,
		EngineSnapshot,
		ProgramProgress,
		WorkoutSessionConfig
	} from '$lib/engine/types';
	import { WorkoutEngine } from '$lib/engine/state-machine';
	import type { AudioPacer } from '$lib/engine/audio';
	import { WakeLockManager, type WakeLockStatus } from '$lib/engine/wakelock';
	import { triggerHaptic } from '$lib/engine/haptics';
	import { recordCompletedWorkout, savePreferences } from '$lib/engine/storage';
	import ExerciseSvg from './ExerciseSvg.svelte';

	let {
		sessionConfig,
		audioPacer,
		audioMode = $bindable<AudioMode>('beeps'),
		hapticsEnabled = $bindable<boolean>(true),
		onExit,
		onCompleted
	}: {
		sessionConfig: WorkoutSessionConfig;
		audioPacer: AudioPacer;
		audioMode: AudioMode;
		hapticsEnabled: boolean;
		onExit: () => void;
		onCompleted: (progress: ProgramProgress) => void;
	} = $props();

	let engine: WorkoutEngine | null = null;
	let wakeLock: WakeLockManager | null = null;
	let wakeLockStatus = $state<WakeLockStatus>('inactive');
	let snapshot = $state<EngineSnapshot | null>(null);
	let savedProgress = $state<ProgramProgress | null>(null);

	const AUDIO_MODES: AudioMode[] = ['beeps', 'both', 'voice', 'mute'];
	const AUDIO_LABELS: Record<AudioMode, string> = {
		beeps: 'Beeps',
		both: 'Beeps + Voice',
		voice: 'Voice',
		mute: 'Muted'
	};

	onMount(() => {
		wakeLock = new WakeLockManager((status) => {
			wakeLockStatus = status;
		});
		void wakeLock.acquire();

		engine = new WorkoutEngine(sessionConfig, {
			onEvent(event) {
				snapshot = event.snapshot;
				audioPacer.handleEvent(event, audioMode);

				if (event.type === 'PHASE_CHANGE') {
					if (event.phase === 'REP_UP' || event.phase === 'WORK') {
						triggerHaptic(35, hapticsEnabled);
					} else if (event.phase === 'HOLD') {
						triggerHaptic([20, 30, 20], hapticsEnabled);
					} else if (event.phase === 'REST' || event.phase === 'SET_REST') {
						triggerHaptic(50, hapticsEnabled);
					} else if (event.phase === 'SUMMARY') {
						triggerHaptic([40, 60, 40, 60, 80], hapticsEnabled);
						void wakeLock?.release();
					}
				}

				if (event.type === 'COMPLETE') {
					void persistCompletion(event.snapshot);
				}
			}
		});

		snapshot = engine.getSnapshot();
		engine.start();
	});

	onDestroy(() => {
		engine?.stop();
		wakeLock?.destroy();
		audioPacer.dispose();
	});

	async function persistCompletion(finalSnap: EngineSnapshot) {
		const progress = await recordCompletedWorkout(
			sessionConfig.program.id,
			sessionConfig.day,
			finalSnap.elapsedMs / 1000,
			finalSnap.completedReps
		);
		savedProgress = progress;
		onCompleted(progress);
	}

	function cycleAudioMode() {
		audioPacer.unlock();
		const idx = AUDIO_MODES.indexOf(audioMode);
		const next = AUDIO_MODES[(idx + 1) % AUDIO_MODES.length];
		audioMode = next;
		void savePreferences({ audioMode: next });
		if (next === 'beeps' || next === 'both') {
			audioPacer.playTone(660, 0.08, 'sine', 0.12);
		}
	}

	function togglePause() {
		if (!engine || !snapshot) return;
		if (snapshot.phase === 'PAUSED') {
			audioPacer.unlock();
			void wakeLock?.acquire();
			engine.resume();
		} else {
			engine.pause();
			void wakeLock?.release();
		}
	}

	function handleSkipPhase() {
		engine?.skipPhase();
	}

	function handleSkipExercise() {
		engine?.skipExercise();
	}

	function handleFinishEarly() {
		engine?.finishEarly();
	}

	function handleExit() {
		engine?.stop();
		void wakeLock?.release();
		onExit();
	}

	function formatClock(ms: number): string {
		const totalSec = Math.max(0, Math.floor(ms / 1000));
		const m = Math.floor(totalSec / 60);
		const s = totalSec % 60;
		return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
	}

	let displayPhase = $derived(
		snapshot ? (snapshot.phase === 'PAUSED' && snapshot.previousPhase ? snapshot.previousPhase : snapshot.phase) : 'COUNTDOWN'
	);

	let phaseAccent = $derived.by(() => {
		switch (displayPhase) {
			case 'HOLD':
				return { stroke: '#22c55e', text: 'text-emerald-400', label: 'HOLD — 3s' };
			case 'REP_UP':
				return { stroke: '#38bdf8', text: 'text-sky-400', label: 'UP!' };
			case 'REP_DOWN':
				return { stroke: '#818cf8', text: 'text-indigo-400', label: 'DOWN' };
			case 'WORK':
				return { stroke: '#38bdf8', text: 'text-sky-400', label: 'WORK' };
			case 'COUNTDOWN':
				return { stroke: '#f59e0b', text: 'text-amber-400', label: 'GET READY' };
			case 'SET_REST':
				return { stroke: '#a1a1aa', text: 'text-zinc-300', label: 'SET REST' };
			case 'REST':
				return { stroke: '#a1a1aa', text: 'text-zinc-300', label: 'REST' };
			default:
				return { stroke: '#38bdf8', text: 'text-sky-400', label: displayPhase };
		}
	});

	const RING_RADIUS = 58;
	const RING_CIRC = 2 * Math.PI * RING_RADIUS;

	let ringOffset = $derived.by(() => {
		if (!snapshot || snapshot.phaseDurationMs <= 0) return 0;
		const frac = Math.max(0, Math.min(1, snapshot.phaseRemainingMs / snapshot.phaseDurationMs));
		return RING_CIRC * (1 - frac);
	});

	let displaySeconds = $derived(snapshot ? Math.max(0, Math.ceil(snapshot.phaseRemainingMs / 1000)) : 0);
</script>

<div
	class="fixed inset-0 z-50 flex flex-col justify-between bg-black text-zinc-100 safe-top safe-bottom"
	role="dialog"
	aria-modal="true"
	aria-label="{sessionConfig.program.name} Workout Player"
>
	{#if snapshot && snapshot.phase === 'SUMMARY'}
		<!-- POST-WORKOUT SUMMARY VIEW -->
		<div class="mx-auto flex w-full max-w-md flex-1 flex-col justify-between px-5 py-6">
			<div class="space-y-6 text-center pt-4">
				<div
					class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-emerald-500/40 bg-emerald-500/10 text-3xl text-emerald-400"
				>
					✓
				</div>
				<div class="space-y-1">
					<p class="font-mono text-xs uppercase tracking-widest text-emerald-400">
						Saved Offline to IndexedDB
					</p>
					<h2 class="text-2xl font-bold tracking-tight">Day {sessionConfig.day} Complete</h2>
					<p class="text-sm text-zinc-400">{sessionConfig.program.name}</p>
				</div>

				<div class="grid grid-cols-3 gap-2.5">
					<div class="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
						<div class="text-xs text-zinc-400">Time</div>
						<div class="mt-1 text-lg font-bold tabular-nums">{formatClock(snapshot.elapsedMs)}</div>
					</div>
					<div class="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
						<div class="text-xs text-zinc-400">
							{sessionConfig.program.mode === 'rep-hold' ? 'Reps' : 'Intervals'}
						</div>
						<div class="mt-1 text-lg font-bold tabular-nums">{snapshot.completedReps}</div>
					</div>
					<div class="rounded-2xl border border-zinc-800 bg-zinc-950 p-3.5">
						<div class="text-xs text-zinc-400">Streak</div>
						<div class="mt-1 text-lg font-bold tabular-nums text-emerald-400">
							{savedProgress ? `${savedProgress.currentStreak}d` : '1d'}
						</div>
					</div>
				</div>

				<!-- Designated Post-Workout Ad Slot (never shown mid-workout) -->
				<div
					class="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/60 px-4 py-5 text-xs text-zinc-500"
					data-ad-slot="post-workout-summary"
				>
					<div class="font-medium text-zinc-400">Post-Workout Sponsor Slot</div>
					<div class="mt-0.5">Clean placement shown only after finishing—never during active sets.</div>
				</div>
			</div>

			<div class="space-y-2.5 pt-4">
				<button
					type="button"
					onclick={handleExit}
					class="w-full rounded-2xl bg-sky-500 py-4 text-base font-semibold text-black hover:bg-sky-400 active:scale-[0.99] transition cursor-pointer"
				>
					Done — Back to Schedule
				</button>
			</div>
		</div>
	{:else if snapshot}
		<!-- ACTIVE DISTRACTION-FREE OLED PLAYER (ZERO ADS) -->
		<div class="mx-auto flex w-full max-w-md flex-1 flex-col justify-between px-5 py-3">
			<!-- Top Bar -->
			<header class="flex items-center justify-between gap-2">
				<button
					type="button"
					onclick={handleExit}
					class="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 cursor-pointer"
				>
					← Exit
				</button>

				<div class="text-center">
					<div class="text-xs font-semibold text-zinc-100">
						Day {snapshot.day} · Set {snapshot.setIndex}/{snapshot.totalSets}
					</div>
					<div class="font-mono text-xs text-zinc-400 tabular-nums">
						{formatClock(snapshot.elapsedMs)}
					</div>
				</div>

				<button
					type="button"
					onclick={cycleAudioMode}
					class="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 hover:border-sky-500/60 cursor-pointer"
					aria-label="Change audio pacer mode"
				>
					{AUDIO_LABELS[audioMode]}
				</button>
			</header>

			<!-- Exercise Visual + Cue -->
			<section class="rounded-3xl border border-zinc-900 bg-zinc-950/80 px-4 py-4 text-center space-y-2">
				<div class="flex items-center justify-between text-xs text-zinc-400">
					<span class="font-mono">
						Exercise {snapshot.exerciseIndex + 1}/{snapshot.totalExercises}
					</span>
					<span class="inline-flex items-center gap-1.5 font-mono">
						<span
							class="h-1.5 w-1.5 rounded-full {wakeLockStatus === 'active'
								? 'bg-emerald-400'
								: 'bg-zinc-600'}"
						></span>
						{wakeLockStatus === 'active' ? 'Wake Lock' : 'Screen Std'}
					</span>
				</div>

				<h2 class="text-lg font-bold tracking-tight text-zinc-50">
					{snapshot.currentExercise.name}
				</h2>

				<ExerciseSvg pose={snapshot.currentExercise.svg} phase={displayPhase} />

				<p class="text-xs leading-relaxed text-zinc-400">
					{snapshot.currentExercise.cue}
				</p>
			</section>

			<!-- Center Phase Ring & Counter -->
			<section class="flex flex-col items-center justify-center py-2 space-y-3">
				<div class="relative flex h-40 w-40 items-center justify-center">
					<svg class="h-40 w-40 -rotate-90" viewBox="0 0 136 136">
						<circle
							cx="68"
							cy="68"
							r={RING_RADIUS}
							fill="none"
							stroke="#18181b"
							stroke-width="8"
						/>
						<circle
							cx="68"
							cy="68"
							r={RING_RADIUS}
							fill="none"
							stroke={phaseAccent.stroke}
							stroke-width="8"
							stroke-linecap="round"
							stroke-dasharray={RING_CIRC}
							stroke-dashoffset={ringOffset}
							style="transition: stroke-dashoffset 0.85s linear, stroke 0.2s ease;"
						/>
					</svg>
					<div class="absolute inset-0 flex flex-col items-center justify-center">
						<span class="text-5xl font-bold tabular-nums tracking-tight text-zinc-50">
							{displaySeconds}
						</span>
						<span class="mt-1 font-mono text-xs font-semibold tracking-wider {phaseAccent.text}">
							{snapshot.phase === 'PAUSED' ? 'PAUSED' : phaseAccent.label}
						</span>
					</div>
				</div>

				<!-- Rep / Next Exercise Strip -->
				<div class="flex flex-wrap items-center justify-center gap-2 text-xs">
					{#if sessionConfig.program.mode === 'rep-hold'}
						<span class="rounded-full border border-zinc-800 bg-zinc-950 px-3.5 py-1 font-mono tabular-nums text-zinc-200">
							Rep {snapshot.repIndex} / {snapshot.totalReps}
						</span>
					{:else}
						<span class="rounded-full border border-zinc-800 bg-zinc-950 px-3.5 py-1 font-mono tabular-nums text-zinc-200">
							Round {snapshot.setIndex} / {snapshot.totalSets}
						</span>
					{/if}
					{#if snapshot.nextExercise && (displayPhase === 'REST' || displayPhase === 'SET_REST')}
						<span class="rounded-full border border-zinc-800 bg-zinc-950 px-3.5 py-1 text-zinc-400">
							Next: <strong class="text-zinc-200">{snapshot.nextExercise.name}</strong>
						</span>
					{/if}
				</div>
			</section>

			<!-- Large Thumb-Friendly Controls -->
			<footer class="space-y-2.5 pt-1">
				<div class="grid grid-cols-4 gap-2.5">
					<button
						type="button"
						onclick={togglePause}
						class="col-span-3 rounded-2xl bg-sky-500 py-4 text-base font-semibold text-black hover:bg-sky-400 active:scale-[0.99] transition cursor-pointer"
					>
						{snapshot.phase === 'PAUSED' ? '▶ Resume' : '⏸ Pause'}
					</button>
					<button
						type="button"
						onclick={handleSkipPhase}
						class="rounded-2xl border border-zinc-800 bg-zinc-950 py-4 text-xs font-semibold text-zinc-200 hover:border-zinc-700 active:scale-[0.99] transition cursor-pointer"
						aria-label="Skip current phase"
					>
						Skip ⏭
					</button>
				</div>

				<div class="flex items-center justify-between px-1 text-xs text-zinc-500">
					<button
						type="button"
						onclick={handleSkipExercise}
						class="hover:text-zinc-300 cursor-pointer"
					>
						Next exercise →
					</button>
					<button
						type="button"
						onclick={handleFinishEarly}
						class="hover:text-zinc-300 cursor-pointer"
					>
						Complete workout
					</button>
				</div>
			</footer>
		</div>
	{/if}
</div>
