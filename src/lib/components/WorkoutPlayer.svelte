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
	import { WakeLockManager } from '$lib/engine/wakelock';
	import { triggerHaptic } from '$lib/engine/haptics';
	import { recordCompletedWorkout, savePreferences } from '$lib/engine/storage';
	import Icon from './Icon.svelte';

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
	let snapshot = $state<EngineSnapshot | null>(null);
	let savedProgress = $state<ProgramProgress | null>(null);
	let showExitConfirm = $state(false);
	let wasPausedBeforeConfirm = false;
	let isStandalone = $state(true);

	onMount(() => {
		const prevOverflow = document.body.style.overflow;
		document.body.style.overflow = 'hidden';

		isStandalone =
			window.matchMedia('(display-mode: standalone)').matches ||
			(navigator as unknown as { standalone?: boolean }).standalone === true;

		wakeLock = new WakeLockManager();
		void wakeLock.acquire();

		engine = new WorkoutEngine(sessionConfig, {
			onEvent(event) {
				snapshot = event.snapshot;
				audioPacer.handleEvent(event, audioMode);

				if (event.type === 'PHASE_CHANGE') {
					if (event.phase === 'REP_UP' || event.phase === 'WORK') {
						triggerHaptic(30, hapticsEnabled);
					} else if (event.phase === 'HOLD') {
						triggerHaptic([18, 28, 18], hapticsEnabled);
					} else if (event.phase === 'REST' || event.phase === 'SET_REST') {
						triggerHaptic(45, hapticsEnabled);
					} else if (event.phase === 'SUMMARY') {
						triggerHaptic([35, 55, 35, 55, 70], hapticsEnabled);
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

		return () => {
			document.body.style.overflow = prevOverflow;
		};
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

	function toggleMute() {
		audioPacer.unlock();
		const next: AudioMode = audioMode === 'mute' ? 'beeps' : 'mute';
		audioMode = next;
		void savePreferences({ audioMode: next });
		if (next !== 'mute') {
			audioPacer.playTone(620, 0.08, 'sine', 0.12);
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
		showExitConfirm = false;
		engine?.finishEarly();
	}

	function requestCloseWorkout() {
		if (!snapshot || snapshot.phase === 'SUMMARY') {
			confirmExit();
			return;
		}
		// If still in initial prep countdown (< 2s elapsed), exit directly without nagging
		if (snapshot.phase === 'COUNTDOWN' && snapshot.elapsedMs < 2000) {
			confirmExit();
			return;
		}
		wasPausedBeforeConfirm = snapshot.phase === 'PAUSED';
		if (!wasPausedBeforeConfirm) {
			engine?.pause();
		}
		showExitConfirm = true;
	}

	function cancelCloseWorkout() {
		showExitConfirm = false;
		if (!wasPausedBeforeConfirm && snapshot?.phase === 'PAUSED') {
			audioPacer.unlock();
			void wakeLock?.acquire();
			engine?.resume();
		}
	}

	function confirmExit() {
		showExitConfirm = false;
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

	let isPaused = $derived(snapshot?.phase === 'PAUSED');

	let displayPhase = $derived(
		snapshot
			? snapshot.phase === 'PAUSED' && snapshot.previousPhase
				? snapshot.previousPhase
				: snapshot.phase
			: 'COUNTDOWN'
	);

	let phaseMeta = $derived.by(() => {
		switch (displayPhase) {
			case 'HOLD':
				return { color: 'var(--hold-accent)', label: 'Hold' };
			case 'REP_UP':
				return { color: 'var(--accent)', label: 'Lift' };
			case 'REP_DOWN':
				return { color: 'var(--text-secondary)', label: 'Lower' };
			case 'WORK':
				return { color: 'var(--accent)', label: 'Work' };
			case 'COUNTDOWN':
				return { color: 'var(--accent)', label: 'Get ready' };
			case 'SET_REST':
				return { color: 'var(--text-secondary)', label: 'Set rest' };
			case 'REST':
				return { color: 'var(--text-secondary)', label: 'Rest' };
			default:
				return { color: 'var(--accent)', label: '' };
		}
	});

	let overallProgressPct = $derived.by(() => {
		if (!snapshot) return 0;
		const totalUnits =
			sessionConfig.program.mode === 'rep-hold'
				? snapshot.totalSets * snapshot.totalExercises * snapshot.totalReps
				: snapshot.totalSets * snapshot.totalExercises;
		return Math.min(100, Math.round((snapshot.completedReps / Math.max(1, totalUnits)) * 100));
	});

	const RING_RADIUS = 88;
	const RING_CIRC = 2 * Math.PI * RING_RADIUS;
</script>

<div
	class="backdrop-enter fixed inset-0 z-50 flex justify-center"
	style="background-color: var(--bg-backdrop);"
	role="dialog"
	aria-modal="true"
	aria-label="{sessionConfig.program.name} Workout"
>
	<div class="sheet-enter app-shell relative flex h-dvh w-full max-w-[430px] flex-col justify-between sm:my-4 sm:h-[calc(100dvh-2rem)] sm:rounded-[32px] overflow-hidden safe-top safe-bottom">
		{#if snapshot && snapshot.phase === 'SUMMARY'}
			<!-- WORKOUT COMPLETE SCREEN -->
			<div class="flex flex-1 flex-col justify-between px-6 py-8">
				<div></div>

				<div class="space-y-7 text-center">
					<div
						class="check-pop mx-auto flex h-20 w-20 items-center justify-center rounded-full"
						style="background-color: var(--bg-tint); color: var(--accent);"
					>
						<Icon name="check" size={36} />
					</div>

					<div class="space-y-1.5">
						<h2 class="text-[26px] font-bold tracking-tight" style="color: var(--text-primary);">
							{sessionConfig.program.customizable
								? 'Session complete'
								: `Day ${sessionConfig.day} complete`}
						</h2>
						<p class="text-[15px]" style="color: var(--text-secondary);">
							{sessionConfig.program.name}
						</p>
					</div>

					<div
						class="grid grid-cols-3 divide-x rounded-2xl border py-4"
						style="background-color: var(--bg-surface); border-color: var(--border);"
					>
						<div class="px-2" style="border-color: var(--border);">
							<div class="text-[12px]" style="color: var(--text-secondary);">Time</div>
							<div class="mt-1 text-[18px] font-bold tabular-nums" style="color: var(--text-primary);">
								{formatClock(snapshot.elapsedMs)}
							</div>
						</div>
						<div class="px-2" style="border-color: var(--border);">
							<div class="text-[12px]" style="color: var(--text-secondary);">
								{sessionConfig.program.mode === 'rep-hold' ? 'Reps' : 'Rounds'}
							</div>
							<div class="mt-1 text-[18px] font-bold tabular-nums" style="color: var(--text-primary);">
								{snapshot.completedReps}
							</div>
						</div>
						<div class="px-2" style="border-color: var(--border);">
							<div class="text-[12px]" style="color: var(--text-secondary);">Streak</div>
							<div class="mt-1 text-[18px] font-bold tabular-nums" style="color: var(--accent);">
								{savedProgress ? `${savedProgress.currentStreak}d` : '1d'}
							</div>
						</div>
					</div>

					{#if !isStandalone}
						<p class="text-[12px] leading-relaxed" style="color: var(--text-secondary);">
							Tip: Add <strong style="color: var(--text-primary);">Workouts</strong> to your Home Screen to keep your streak saved safely on iPhone.
						</p>
					{/if}
				</div>

				<div class="space-y-3">
					<button
						type="button"
						onclick={confirmExit}
						class="pressable w-full rounded-xl py-3.5 text-[16px] font-semibold cursor-pointer"
						style="background-color: var(--accent); color: var(--accent-fg);"
					>
						Done
					</button>
					<!-- Reserved post-workout banner ad space (never shown mid-workout) -->
					<div class="min-h-[56px] w-full" data-ad-slot="summary-bottom-banner" aria-hidden="true"></div>
				</div>
			</div>
		{:else if snapshot}
			<!-- ACTIVE WORKOUT SCREEN (Pure minimalist Option B ring + GPU CSS drain) -->
			<div class="flex flex-1 flex-col justify-between px-6 pb-4 pt-2">
				<!-- Top Progress Bar + Header (Sound left, Close × right) -->
				<div class="space-y-4">
					<div
						class="h-1.5 w-full overflow-hidden rounded-full"
						style="background-color: var(--ring-track);"
					>
						<div
							class="h-full rounded-full transition-all duration-300"
							style="width: {Math.max(4, overallProgressPct)}%; background-color: var(--accent);"
						></div>
					</div>

					<header class="flex items-center justify-between">
						<button
							type="button"
							onclick={toggleMute}
							class="pressable-icon flex h-10 w-10 -ml-2 items-center justify-center rounded-full cursor-pointer"
							style="color: {audioMode === 'mute' ? 'var(--text-tertiary)' : 'var(--accent)'};"
							aria-label={audioMode === 'mute' ? 'Unmute audio' : 'Mute audio'}
						>
							<Icon name={audioMode === 'mute' ? 'sound-off' : 'sound-on'} size={21} />
						</button>

						<div class="text-center">
							<div class="text-[15px] font-semibold" style="color: var(--text-primary);">
								{sessionConfig.program.shortName}
							</div>
							<div class="text-[12px] tabular-nums" style="color: var(--text-secondary);">
								{#if snapshot.totalExercises > 1}
									Move {snapshot.exerciseIndex + 1} of {snapshot.totalExercises} · {formatClock(snapshot.elapsedMs)}
								{:else}
									Set {snapshot.setIndex} of {snapshot.totalSets} · {formatClock(snapshot.elapsedMs)}
								{/if}
							</div>
						</div>

						<button
							type="button"
							onclick={requestCloseWorkout}
							class="pressable-icon flex h-10 w-10 -mr-2 items-center justify-center rounded-full cursor-pointer"
							style="color: var(--text-secondary);"
							aria-label="Close workout"
						>
							<Icon name="close" size={21} />
						</button>
					</header>
				</div>

				<!-- Centerpiece: Exercise Title + GPU-Animated Progress Ring -->
				<div class="flex flex-col items-center justify-center space-y-6 py-4 text-center">
					<div class="space-y-1.5 px-2">
						<h2 class="text-[22px] font-bold tracking-tight" style="color: var(--text-primary);">
							{displayPhase === 'REST' || displayPhase === 'SET_REST'
								? snapshot.nextExercise
									? `Next: ${snapshot.nextExercise.name}`
									: 'Rest'
								: snapshot.currentExercise.name}
						</h2>
						<p class="mx-auto max-w-[300px] text-[13px] leading-relaxed" style="color: var(--text-secondary);">
							{displayPhase === 'REST' || displayPhase === 'SET_REST'
								? 'Catch your breath and get ready.'
								: snapshot.currentExercise.cue}
						</p>
					</div>

					<!-- Circular Ring keyed to phaseId for silky 100% -> 0% GPU drain -->
					{#key snapshot.phaseId}
						<div class="phase-pulse relative flex h-[216px] w-[216px] items-center justify-center">
							<svg class="h-[216px] w-[216px] -rotate-90" viewBox="0 0 216 216">
								<circle
									cx="108"
									cy="108"
									r={RING_RADIUS}
									fill="none"
									stroke="var(--ring-track)"
									stroke-width="11"
								/>
								<circle
									cx="108"
									cy="108"
									r={RING_RADIUS}
									fill="none"
									stroke={phaseMeta.color}
									stroke-width="11"
									stroke-linecap="round"
									stroke-dasharray={RING_CIRC}
									class="ring-drain"
									style="--ring-circ: {RING_CIRC}; animation-duration: {Math.max(100, snapshot.phaseDurationMs)}ms; animation-play-state: {isPaused ? 'paused' : 'running'};"
								/>
							</svg>
							<div class="absolute inset-0 flex flex-col items-center justify-center">
								{#key snapshot.displaySeconds}
									<span
										class="digit-tick text-[56px] font-bold leading-none tabular-nums tracking-tight"
										style="color: var(--text-primary);"
									>
										{snapshot.displaySeconds}
									</span>
								{/key}
								<span
									class="mt-2 text-[15px] font-semibold transition-colors duration-200"
									style="color: {isPaused ? 'var(--text-secondary)' : phaseMeta.color};"
								>
									{isPaused ? 'Paused' : phaseMeta.label}
								</span>
							</div>
						</div>
					{/key}

					<!-- Subtle Rep / Set Pill -->
					<div class="flex items-center gap-2">
						{#if sessionConfig.program.mode === 'rep-hold'}
							<span
								class="rounded-full px-3.5 py-1.5 text-[13px] font-medium tabular-nums"
								style="background-color: var(--bg-tint); color: var(--accent);"
							>
								Rep {snapshot.repIndex} of {snapshot.totalReps}
							</span>
						{/if}
						<span
							class="rounded-full px-3.5 py-1.5 text-[13px] font-medium tabular-nums"
							style="background-color: var(--bg-subtle); color: var(--text-secondary);"
						>
							Set {snapshot.setIndex} of {snapshot.totalSets}
						</span>
					</div>
				</div>

				<!-- Bottom Controls -->
				<div class="space-y-3">
					<div class="grid grid-cols-2 gap-3">
						<button
							type="button"
							onclick={handleSkipPhase}
							class="pressable flex items-center justify-center gap-2 rounded-xl border-[1.5px] py-3.5 text-[15px] font-semibold cursor-pointer"
							style="border-color: var(--accent); color: var(--accent); background-color: transparent;"
						>
							<Icon name="skip" size={16} />
							<span>Skip</span>
						</button>

						<button
							type="button"
							onclick={togglePause}
							class="pressable flex items-center justify-center gap-2 rounded-xl py-3.5 text-[15px] font-semibold cursor-pointer"
							style="background-color: var(--accent); color: var(--accent-fg);"
						>
							<Icon name={isPaused ? 'play' : 'pause'} size={16} />
							<span>{isPaused ? 'Resume' : 'Pause'}</span>
						</button>
					</div>

					<div class="flex items-center justify-between px-1 pt-1 text-[13px]" style="color: var(--text-secondary);">
						{#if snapshot.totalExercises > 1}
							<button
								type="button"
								onclick={handleSkipExercise}
								class="pressable-icon hover:underline cursor-pointer"
							>
								Next move
							</button>
						{:else}
							<span></span>
						{/if}
						<button
							type="button"
							onclick={handleFinishEarly}
							class="pressable-icon hover:underline cursor-pointer"
						>
							Finish early
						</button>
					</div>
				</div>
			</div>
		{/if}

		<!-- Native iOS Confirmation Sheet when closing active workout -->
		{#if showExitConfirm}
			<div
				class="backdrop-enter absolute inset-0 z-50 flex items-end justify-center bg-black/40 p-4 backdrop-blur-[2px]"
				role="alertdialog"
				aria-modal="true"
				aria-label="End workout confirmation"
			>
				<div
					class="sheet-enter w-full rounded-3xl border p-5 space-y-4"
					style="background-color: var(--bg-surface); border-color: var(--border); box-shadow: var(--shadow-shell);"
				>
					<div class="space-y-1 text-center">
						<h3 class="text-[18px] font-bold" style="color: var(--text-primary);">End workout?</h3>
						<p class="text-[13px]" style="color: var(--text-secondary);">
							Your progress for this session won't be saved.
						</p>
					</div>

					<div class="space-y-2.5">
						<button
							type="button"
							onclick={cancelCloseWorkout}
							class="pressable w-full rounded-xl py-3.5 text-[15px] font-semibold cursor-pointer"
							style="background-color: var(--accent); color: var(--accent-fg);"
						>
							Keep going
						</button>
						<button
							type="button"
							onclick={confirmExit}
							class="pressable w-full rounded-xl py-3.5 text-[15px] font-semibold text-red-500 cursor-pointer"
							style="background-color: var(--bg-subtle);"
						>
							End workout
						</button>
					</div>
				</div>
			</div>
		{/if}
	</div>
</div>
