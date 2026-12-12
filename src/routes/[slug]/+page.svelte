<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { PageData } from './$types';
	import type {
		AudioMode,
		ProgramProgress,
		WorkoutSessionConfig
	} from '$lib/engine/types';
	import { estimateSessionMinutes, getDaySchedule } from '$lib/programs/registry';
	import { AudioPacer } from '$lib/engine/audio';
	import {
		DEFAULT_PREFERENCES,
		getPreferences,
		getProgramProgress,
		savePreferences
	} from '$lib/engine/storage';
	import Icon from '$lib/components/Icon.svelte';
	import IosToggle from '$lib/components/IosToggle.svelte';
	import ScheduleView from '$lib/components/ScheduleView.svelte';
	import WorkoutPlayer from '$lib/components/WorkoutPlayer.svelte';

	let { data }: { data: PageData } = $props();
	let program = $derived(data.program);

	let progress = $state<ProgramProgress | null>(null);
	let selectedDay = $state(1);
	let selectedExerciseId = $state<string | null>(null);
	let expandedExerciseId = $state<string | null>(null);
	let showSchedule = $state(false);

	let beepsEnabled = $state(true);
	let voiceEnabled = $state(false);
	let hapticsEnabled = $state(DEFAULT_PREFERENCES.hapticsEnabled);
	let countdownSec = $state(DEFAULT_PREFERENCES.countdownSec);

	// Custom HIIT settings
	let hiitWorkSec = $state(DEFAULT_PREFERENCES.hiitWorkSec);
	let hiitRestSec = $state(DEFAULT_PREFERENCES.hiitRestSec);
	let hiitRounds = $state(DEFAULT_PREFERENCES.hiitRounds);

	let activeSession = $state<WorkoutSessionConfig | null>(null);
	const audioPacer = new AudioPacer();

	let audioMode = $derived<AudioMode>(
		beepsEnabled && voiceEnabled
			? 'both'
			: beepsEnabled
				? 'beeps'
				: voiceEnabled
					? 'voice'
					: 'mute'
	);

	let completedSet = $derived(new Set(progress?.completedDays ?? []));
	let daySchedule = $derived(getDaySchedule(program, selectedDay));
	let estimatedMinutes = $derived(
		program.customizable
			? estimateSessionMinutes(program, daySchedule, hiitWorkSec, hiitRestSec, hiitRounds)
			: estimateSessionMinutes(program, daySchedule)
	);

	// Top horizontal progress bar fraction
	let programProgressPct = $derived(
		program.customizable
			? 100
			: Math.max(4, Math.round((Math.max(1, completedSet.size) / program.schedule.length) * 100))
	);

	// Circular hero ring (matches Option B!)
	const HERO_RADIUS = 68;
	const HERO_CIRC = 2 * Math.PI * HERO_RADIUS;
	let heroRingOffset = $derived.by(() => {
		if (program.customizable) {
			const ratio = hiitWorkSec / Math.max(1, hiitWorkSec + hiitRestSec);
			return HERO_CIRC * (1 - ratio);
		}
		const frac = Math.max(0.28, selectedDay / Math.max(1, program.schedule.length));
		return HERO_CIRC * (1 - Math.min(1, frac));
	});

	async function hydrateLocalState(programId: string, maxDays: number) {
		const [prog, prefs] = await Promise.all([getProgramProgress(programId), getPreferences()]);
		progress = prog;
		beepsEnabled = prefs.audioMode === 'beeps' || prefs.audioMode === 'both';
		voiceEnabled = prefs.audioMode === 'voice' || prefs.audioMode === 'both';
		hapticsEnabled = prefs.hapticsEnabled;
		countdownSec = prefs.countdownSec;
		hiitWorkSec = prefs.hiitWorkSec;
		hiitRestSec = prefs.hiitRestSec;
		hiitRounds = prefs.hiitRounds;

		let nextDay = 1;
		const done = new Set(prog.completedDays);
		for (let d = 1; d <= maxDays; d++) {
			if (!done.has(d)) {
				nextDay = d;
				break;
			}
			nextDay = maxDays;
		}
		selectedDay = nextDay;
		selectedExerciseId = program.exercises[0]?.id ?? null;
		expandedExerciseId = null;
	}

	$effect(() => {
		const id = program.id;
		const maxDays = program.schedule.length;
		if (typeof window !== 'undefined') {
			void hydrateLocalState(id, maxDays);
		}
	});

	onMount(() => {
		return () => {
			audioPacer.dispose();
		};
	});

	function persistAudio() {
		audioPacer.unlock();
		const next: AudioMode =
			beepsEnabled && voiceEnabled
				? 'both'
				: beepsEnabled
					? 'beeps'
					: voiceEnabled
						? 'voice'
						: 'mute';
		void savePreferences({ audioMode: next });
		if (beepsEnabled) {
			audioPacer.playTone(620, 0.07, 'sine', 0.1);
		}
	}

	function toggleQuickSound() {
		if (beepsEnabled || voiceEnabled) {
			beepsEnabled = false;
			voiceEnabled = false;
		} else {
			beepsEnabled = true;
		}
		persistAudio();
	}

	function handleStartWorkout() {
		audioPacer.unlock();

		const timing = program.customizable
			? {
					...program.timing,
					countdownSec,
					workSec: hiitWorkSec,
					restBetweenExercisesSec: hiitRestSec,
					restBetweenSetsSec: hiitRestSec
				}
			: {
					...program.timing,
					countdownSec
				};

		if (program.customizable) {
			void savePreferences({ hiitWorkSec, hiitRestSec, hiitRounds });
		}

		activeSession = {
			program,
			day: selectedDay,
			sets: program.customizable ? hiitRounds : daySchedule.sets,
			reps: daySchedule.reps,
			timing
		};
	}

	function handleCompleted(updated: ProgramProgress) {
		progress = updated;
	}

	function handleExitPlayer() {
		activeSession = null;
		const done = new Set(progress?.completedDays ?? []);
		if (done.has(selectedDay) && selectedDay < program.schedule.length) {
			selectedDay = selectedDay + 1;
		}
	}

	function stepHiit(field: 'work' | 'rest' | 'rounds', delta: number) {
		if (field === 'work') hiitWorkSec = Math.max(5, Math.min(180, hiitWorkSec + delta));
		if (field === 'rest') hiitRestSec = Math.max(5, Math.min(120, hiitRestSec + delta));
		if (field === 'rounds') hiitRounds = Math.max(1, Math.min(30, hiitRounds + delta));
		void savePreferences({ hiitWorkSec, hiitRestSec, hiitRounds });
	}

	function resetHiitDefaults() {
		hiitWorkSec = 20;
		hiitRestSec = 10;
		hiitRounds = 8;
		void savePreferences({ hiitWorkSec, hiitRestSec, hiitRounds });
	}
</script>

<svelte:head>
	<title>{program.seo.title}</title>
	<meta name="description" content={program.seo.description} />
</svelte:head>

{#if showSchedule}
	<ScheduleView
		{program}
		{selectedDay}
		completedDays={completedSet}
		onSelectDay={(d) => (selectedDay = d)}
		onClose={() => (showSchedule = false)}
	/>
{/if}

{#if activeSession}
	<WorkoutPlayer
		sessionConfig={activeSession}
		{audioPacer}
		audioMode={audioMode}
		bind:hapticsEnabled
		onExit={handleExitPlayer}
		onCompleted={handleCompleted}
	/>
{/if}

<div class="flex flex-1 flex-col justify-between">
	<main class="flex-1 px-6 pb-5 safe-top flex flex-col">
		<!-- Top Thin Progress Bar (Option B Signature) -->
		<div class="pt-1 pb-4">
			<div
				class="h-1.5 w-full overflow-hidden rounded-full"
				style="background-color: var(--ring-track);"
			>
				<div
					class="h-full rounded-full transition-all duration-300"
					style="width: {programProgressPct}%; background-color: var(--accent);"
				></div>
			</div>
		</div>

		<!-- Clean iOS Navigation Row -->
		<header class="flex items-center justify-between">
			<a
				href={resolve('/')}
				class="flex h-10 w-10 -ml-2 items-center justify-center rounded-full"
				style="color: var(--accent);"
				aria-label="Back to Workouts"
			>
				<Icon name="chevron-left" size={24} />
			</a>

			<h1 class="text-[17px] font-semibold tracking-tight" style="color: var(--text-primary);">
				{program.name}
			</h1>

			<button
				type="button"
				onclick={toggleQuickSound}
				class="flex h-10 w-10 -mr-2 items-center justify-center rounded-full cursor-pointer"
				style="color: {beepsEnabled || voiceEnabled ? 'var(--accent)' : 'var(--text-tertiary)'};"
				aria-label={beepsEnabled || voiceEnabled ? 'Mute sound' : 'Unmute sound'}
			>
				<Icon name={beepsEnabled || voiceEnabled ? 'sound-on' : 'sound-off'} size={21} />
			</button>
		</header>

		<!-- Immediate Ring Hero (Option B Centerpiece) -->
		<section class="flex flex-col items-center pt-3 pb-5 text-center">
			<div class="relative flex h-[156px] w-[156px] items-center justify-center">
				<svg class="h-[156px] w-[156px] -rotate-90" viewBox="0 0 164 164">
					<circle
						cx="82"
						cy="82"
						r={HERO_RADIUS}
						fill="none"
						stroke="var(--ring-track)"
						stroke-width="10"
					/>
					<circle
						cx="82"
						cy="82"
						r={HERO_RADIUS}
						fill="none"
						stroke="var(--accent)"
						stroke-width="10"
						stroke-linecap="round"
						stroke-dasharray={HERO_CIRC}
						stroke-dashoffset={heroRingOffset}
						style="transition: stroke-dashoffset 0.35s ease;"
					/>
				</svg>
				<div class="absolute inset-0 flex flex-col items-center justify-center">
					<span
						class="text-[26px] font-bold tracking-tight tabular-nums"
						style="color: var(--text-primary);"
					>
						{program.customizable ? `${hiitWorkSec}s` : `Day ${selectedDay}`}
					</span>
					<span class="mt-0.5 text-[14px] tabular-nums" style="color: var(--text-secondary);">
						{estimatedMinutes} min
					</span>
				</div>
			</div>

			<p class="mt-4 text-[14px] tabular-nums" style="color: var(--text-secondary);">
				{#if program.customizable}
					{hiitRounds} rounds · {hiitWorkSec}s work · {hiitRestSec}s rest
				{:else if program.mode === 'rep-hold'}
					{daySchedule.sets} {daySchedule.sets === 1 ? 'set' : 'sets'} · {daySchedule.reps} reps · {program.timing.holdSec ?? 3}s hold
				{:else}
					{daySchedule.sets} {daySchedule.sets === 1 ? 'round' : 'rounds'} · {program.timing.workSec ?? 30}s work · {program.timing.restBetweenExercisesSec}s rest
				{/if}
			</p>

			<!-- Option B Side-by-Side Primary Action Row -->
			<div class="mt-5 grid w-full grid-cols-2 gap-3">
				{#if !program.customizable}
					<button
						type="button"
						onclick={() => (showSchedule = true)}
						class="rounded-xl border-[1.5px] py-3 text-[15px] font-semibold transition-colors active:scale-[0.99] cursor-pointer"
						style="border-color: var(--accent); color: var(--accent); background-color: transparent;"
					>
						Schedule
					</button>
				{:else}
					<button
						type="button"
						onclick={resetHiitDefaults}
						class="rounded-xl border-[1.5px] py-3 text-[15px] font-semibold transition-colors active:scale-[0.99] cursor-pointer"
						style="border-color: var(--accent); color: var(--accent); background-color: transparent;"
					>
						Tabata 20/10
					</button>
				{/if}

				<button
					type="button"
					onclick={handleStartWorkout}
					class="rounded-xl py-3 text-[15px] font-semibold transition-opacity hover:opacity-95 active:scale-[0.99] cursor-pointer"
					style="background-color: var(--accent); color: var(--accent-fg);"
				>
					Start
				</button>
			</div>
		</section>

		<!-- HIIT Steppers OR Exercise List -->
		{#if program.customizable}
			<section class="space-y-2.5 flex-1" aria-label="Interval settings">
				{#each [
					{ key: 'work' as const, label: 'Work', value: `${hiitWorkSec}s`, step: 5 },
					{ key: 'rest' as const, label: 'Rest', value: `${hiitRestSec}s`, step: 5 },
					{ key: 'rounds' as const, label: 'Rounds', value: String(hiitRounds), step: 1 }
				] as row (row.key)}
					<div
						class="flex items-center justify-between rounded-xl border px-4 py-3"
						style="background-color: var(--bg-surface); border-color: var(--border);"
					>
						<span class="text-[15px] font-medium" style="color: var(--text-primary);">
							{row.label}
						</span>
						<div class="flex items-center gap-3">
							<button
								type="button"
								onclick={() => stepHiit(row.key, -row.step)}
								class="flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
								style="background-color: var(--bg-tint); color: var(--accent);"
								aria-label="Decrease {row.label}"
							>
								<Icon name="minus" size={16} />
							</button>
							<span class="w-11 text-center text-[15px] font-semibold tabular-nums" style="color: var(--text-primary);">
								{row.value}
							</span>
							<button
								type="button"
								onclick={() => stepHiit(row.key, row.step)}
								class="flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
								style="background-color: var(--bg-tint); color: var(--accent);"
								aria-label="Increase {row.label}"
							>
								<Icon name="plus" size={16} />
							</button>
						</div>
					</div>
				{/each}
			</section>
		{:else}
			<section class="space-y-2 flex-1" aria-label="Exercises">
				{#each program.exercises as ex (ex.id)}
					{@const isSelected = selectedExerciseId === ex.id}
					{@const isExpanded = expandedExerciseId === ex.id}
					<button
						type="button"
						onclick={() => {
							selectedExerciseId = ex.id;
							expandedExerciseId = isExpanded ? null : ex.id;
						}}
						class="w-full rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer"
						style={isSelected
							? 'background-color: var(--bg-tint); border-color: transparent;'
							: 'background-color: var(--bg-surface); border-color: var(--border);'}
					>
						<div class="flex items-center justify-between gap-3">
							<span class="text-[15px] font-medium" style="color: var(--text-primary);">
								{ex.name}
							</span>
							{#if isSelected}
								<span class="shrink-0" style="color: var(--accent);">
									<Icon name="check" size={18} />
								</span>
							{/if}
						</div>
						{#if isExpanded}
							<p class="mt-1.5 text-[13px] leading-relaxed" style="color: var(--text-secondary);">
								{ex.cue}
							</p>
						{/if}
					</button>
				{/each}
			</section>
		{/if}
	</main>

	<!-- Option B Compact Audio Footer -->
	<footer
		class="flex items-center justify-center gap-7 border-t px-6 py-4 safe-bottom"
		style="border-color: var(--border); background-color: var(--bg-app);"
	>
		<div class="flex items-center gap-2.5">
			<span class="text-[14px] font-medium" style="color: var(--text-primary);">Beeps</span>
			<IosToggle bind:checked={beepsEnabled} label="Toggle audio beeps" onchange={persistAudio} />
		</div>
		<div class="flex items-center gap-2.5">
			<span class="text-[14px] font-medium" style="color: var(--text-primary);">Voice</span>
			<IosToggle bind:checked={voiceEnabled} label="Toggle voice cues" onchange={persistAudio} />
		</div>
	</footer>
</div>
