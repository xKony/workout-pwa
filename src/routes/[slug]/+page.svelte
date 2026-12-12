<script lang="ts">
	import { onMount } from 'svelte';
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
		resetProgramProgress,
		savePreferences
	} from '$lib/engine/storage';
	import WorkoutPlayer from '$lib/components/WorkoutPlayer.svelte';
	import IosInstallBanner from '$lib/components/IosInstallBanner.svelte';

	let { data }: { data: PageData } = $props();
	let program = $derived(data.program);

	let progress = $state<ProgramProgress | null>(null);
	let selectedDay = $state(1);
	let audioMode = $state<AudioMode>(DEFAULT_PREFERENCES.audioMode);
	let hapticsEnabled = $state(DEFAULT_PREFERENCES.hapticsEnabled);

	// Custom HIIT settings (only shown when program.customizable is true)
	let hiitWorkSec = $state(DEFAULT_PREFERENCES.hiitWorkSec);
	let hiitRestSec = $state(DEFAULT_PREFERENCES.hiitRestSec);
	let hiitRounds = $state(DEFAULT_PREFERENCES.hiitRounds);

	let activeSession = $state<WorkoutSessionConfig | null>(null);
	const audioPacer = new AudioPacer();

	let completedSet = $derived(new Set(progress?.completedDays ?? []));
	let daySchedule = $derived(getDaySchedule(program, selectedDay));
	let estimatedMinutes = $derived(
		program.customizable
			? estimateSessionMinutes(program, daySchedule, hiitWorkSec, hiitRestSec, hiitRounds)
			: estimateSessionMinutes(program, daySchedule)
	);

	async function hydrateLocalState(programId: string, maxDays: number) {
		const [prog, prefs] = await Promise.all([getProgramProgress(programId), getPreferences()]);
		progress = prog;
		audioMode = prefs.audioMode;
		hapticsEnabled = prefs.hapticsEnabled;
		hiitWorkSec = prefs.hiitWorkSec;
		hiitRestSec = prefs.hiitRestSec;
		hiitRounds = prefs.hiitRounds;

		// Select first uncompleted day by default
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

	function handleStartWorkout() {
		// Synchronous iOS Safari audio unlock inside the exact click gesture!
		audioPacer.unlock();

		const timing = program.customizable
			? {
					...program.timing,
					workSec: hiitWorkSec,
					restBetweenExercisesSec: hiitRestSec,
					restBetweenSetsSec: hiitRestSec
				}
			: program.timing;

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

	async function handleResetProgress() {
		progress = await resetProgramProgress(program.id);
		selectedDay = 1;
	}

	function updateAudioMode(mode: AudioMode) {
		audioMode = mode;
		audioPacer.unlock();
		void savePreferences({ audioMode: mode });
	}
</script>

<svelte:head>
	<title>{program.seo.title}</title>
	<meta name="description" content={program.seo.description} />
	<meta name="keywords" content={program.seo.keywords.join(', ')} />
</svelte:head>

{#if activeSession}
	<WorkoutPlayer
		sessionConfig={activeSession}
		{audioPacer}
		bind:audioMode
		bind:hapticsEnabled
		onExit={handleExitPlayer}
		onCompleted={handleCompleted}
	/>
{/if}

<article class="space-y-8">
	<IosInstallBanner />

	<!-- Hero + Instant Start Card -->
	<section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
		<div class="lg:col-span-7 space-y-3">
			<div class="flex flex-wrap items-center gap-2 text-xs">
				<span class="rounded-full border border-zinc-800 bg-zinc-950 px-3 py-0.5 font-medium text-sky-400">
					{program.badge}
				</span>
				<span class="text-zinc-500">·</span>
				<span class="text-zinc-400">
					{program.mode === 'rep-hold'
						? `${program.timing.holdSec ?? 3}s Isometric Hold Pacer`
						: 'Interval Timer'}
				</span>
			</div>

			<h1 class="text-2xl sm:text-4xl font-bold tracking-tight text-zinc-50">
				{program.name}
			</h1>

			<p class="text-sm sm:text-base text-zinc-400 leading-relaxed">
				{program.description}
			</p>
		</div>

		<!-- Primary Action Card (2-Second Start) -->
		<div class="lg:col-span-5 rounded-3xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
			<div class="flex items-center justify-between text-xs">
				<div>
					<div class="font-semibold text-zinc-100">
						{program.customizable ? 'Custom Session Ready' : `Day ${selectedDay} of ${program.schedule.length}`}
					</div>
					<div class="mt-0.5 text-zinc-400 tabular-nums">
						{#if program.customizable}
							{hiitRounds} rounds · {hiitWorkSec}s work / {hiitRestSec}s rest · ~{estimatedMinutes} min
						{:else if program.mode === 'rep-hold'}
							{daySchedule.sets} {daySchedule.sets === 1 ? 'set' : 'sets'} × {daySchedule.reps} reps · ~{estimatedMinutes} min
						{:else}
							{daySchedule.sets} {daySchedule.sets === 1 ? 'circuit' : 'circuits'} × {program.exercises.length} exercises · ~{estimatedMinutes} min
						{/if}
					</div>
				</div>
				<span class="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 font-mono text-[11px] text-emerald-400">
					Free
				</span>
			</div>

			{#if program.customizable}
				<div class="grid grid-cols-3 gap-2 text-xs">
					<label class="rounded-xl border border-zinc-800 bg-black p-2.5 space-y-1">
						<span class="block text-zinc-400">Work (s)</span>
						<input
							type="number"
							min="5"
							max="180"
							bind:value={hiitWorkSec}
							class="w-full bg-transparent text-base font-bold tabular-nums text-zinc-100 focus:outline-none"
						/>
					</label>
					<label class="rounded-xl border border-zinc-800 bg-black p-2.5 space-y-1">
						<span class="block text-zinc-400">Rest (s)</span>
						<input
							type="number"
							min="3"
							max="120"
							bind:value={hiitRestSec}
							class="w-full bg-transparent text-base font-bold tabular-nums text-zinc-100 focus:outline-none"
						/>
					</label>
					<label class="rounded-xl border border-zinc-800 bg-black p-2.5 space-y-1">
						<span class="block text-zinc-400">Rounds</span>
						<input
							type="number"
							min="1"
							max="30"
							bind:value={hiitRounds}
							class="w-full bg-transparent text-base font-bold tabular-nums text-zinc-100 focus:outline-none"
						/>
					</label>
				</div>
			{/if}

			<!-- Audio Pacer Selector -->
			<div class="space-y-1.5">
				<div class="text-xs text-zinc-400">Audio Pacer</div>
				<div class="grid grid-cols-4 gap-1.5 text-xs">
					{#each [
						{ id: 'beeps', label: 'Beeps' },
						{ id: 'both', label: 'Both' },
						{ id: 'voice', label: 'Voice' },
						{ id: 'mute', label: 'Mute' }
					] as opt (opt.id)}
						<button
							type="button"
							onclick={() => updateAudioMode(opt.id as AudioMode)}
							class="rounded-xl border py-2 font-medium transition cursor-pointer {audioMode === opt.id
								? 'border-sky-500 bg-sky-500/15 text-sky-300'
								: 'border-zinc-800 bg-black text-zinc-400 hover:border-zinc-700'}"
						>
							{opt.label}
						</button>
					{/each}
				</div>
			</div>

			<button
				type="button"
				onclick={handleStartWorkout}
				class="w-full rounded-2xl bg-sky-500 py-4 text-base font-semibold text-black hover:bg-sky-400 active:scale-[0.99] transition cursor-pointer"
			>
				▶ {program.customizable ? 'Start Interval Timer' : `Start Day ${selectedDay}`}
			</button>

			<div class="flex items-center justify-between text-xs text-zinc-500">
				<span>Wake Lock + Offline IDB</span>
				{#if completedSet.size > 0}
					<span class="text-emerald-400 font-mono tabular-nums">
						Streak: {progress?.currentStreak ?? 0}d ({completedSet.size}/{program.schedule.length})
					</span>
				{/if}
			</div>
		</div>
	</section>

	<!-- Interactive Day Selector & Streak Calendar -->
	{#if !program.customizable}
		<section class="rounded-3xl border border-zinc-900 bg-zinc-950/60 p-5 space-y-4">
			<div class="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h2 class="text-base font-bold text-zinc-100">
						{program.schedule.length}-Day Progression &amp; Streak Calendar
					</h2>
					<p class="text-xs text-zinc-400">Tap any day to preview or start from that exact point.</p>
				</div>
				{#if completedSet.size > 0}
					<button
						type="button"
						onclick={handleResetProgress}
						class="text-xs text-zinc-500 underline hover:text-zinc-300 cursor-pointer"
					>
						Reset streak
					</button>
				{/if}
			</div>

			<div class="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
				{#each program.schedule as item (item.day)}
					{@const done = completedSet.has(item.day)}
					{@const active = selectedDay === item.day}
					<button
						type="button"
						onclick={() => (selectedDay = item.day)}
						class="h-10 rounded-xl border text-xs font-mono tabular-nums transition cursor-pointer {done
							? active
								? 'border-sky-400 bg-emerald-500/20 text-emerald-300 font-bold'
								: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-semibold'
							: active
								? 'border-sky-500 bg-sky-500/15 text-sky-300 font-bold'
								: 'border-zinc-800 bg-black text-zinc-400 hover:border-zinc-700'}"
						aria-label="Day {item.day}{done ? ' completed' : ''}"
					>
						{done ? '✓' : item.day}
					</button>
				{/each}
			</div>
		</section>
	{/if}

	<!-- Exercises Breakdown (SEO-rich instructions) -->
	<section class="space-y-3">
		<h2 class="text-lg font-bold text-zinc-100">
			Exercises ({program.exercises.length})
		</h2>
		<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
			{#each program.exercises as ex, i (ex.id)}
				<div class="rounded-2xl border border-zinc-900 bg-zinc-950 p-4 space-y-1">
					<div class="flex items-center justify-between text-xs">
						<span class="font-semibold text-zinc-100">{i + 1}. {ex.name}</span>
						{#if ex.bilateral}
							<span class="font-mono text-zinc-500">Alternating</span>
						{/if}
					</div>
					<p class="text-xs text-zinc-400 leading-relaxed">{ex.cue}</p>
				</div>
			{/each}
		</div>
	</section>

	<!-- Full Crawl-Friendly Schedule Table (SEO Goldmine) -->
	{#if !program.customizable}
		<section class="space-y-3">
			<h2 class="text-lg font-bold text-zinc-100">Full {program.shortName} Schedule Table</h2>
			<div class="overflow-x-auto rounded-2xl border border-zinc-900 bg-zinc-950">
				<table class="w-full text-left text-xs">
					<thead class="border-b border-zinc-900 text-zinc-400">
						<tr>
							<th class="px-4 py-3 font-medium">Day</th>
							<th class="px-4 py-3 font-medium">Sets / Circuits</th>
							<th class="px-4 py-3 font-medium">
								{program.mode === 'rep-hold' ? 'Reps per Exercise' : 'Exercises'}
							</th>
							<th class="px-4 py-3 font-medium">Status</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-zinc-900/80 tabular-nums">
						{#each program.schedule as row (row.day)}
							{@const done = completedSet.has(row.day)}
							<tr
								class="hover:bg-zinc-900/50 cursor-pointer {selectedDay === row.day ? 'bg-sky-500/5' : ''}"
								onclick={() => (selectedDay = row.day)}
							>
								<td class="px-4 py-2.5 font-mono font-semibold text-zinc-200">Day {row.day}</td>
								<td class="px-4 py-2.5 text-zinc-300">{row.sets}</td>
								<td class="px-4 py-2.5 text-zinc-300">{row.reps}</td>
								<td class="px-4 py-2.5">
									{#if done}
										<span class="text-emerald-400 font-medium">Completed ✓</span>
									{:else if selectedDay === row.day}
										<span class="text-sky-400 font-medium">Selected</span>
									{:else}
										<span class="text-zinc-600">—</span>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}

	<!-- FAQ -->
	{#if program.faq.length > 0}
		<section class="space-y-3">
			<h2 class="text-lg font-bold text-zinc-100">Quick Questions</h2>
			<div class="space-y-2.5">
				{#each program.faq as item (item.q)}
					<div class="rounded-2xl border border-zinc-900 bg-zinc-950 p-4 space-y-1">
						<h3 class="text-sm font-semibold text-zinc-100">{item.q}</h3>
						<p class="text-xs text-zinc-400 leading-relaxed">{item.a}</p>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<!-- Designated Overview Footer Ad Slot (Strictly Non-Intrusive) -->
	<aside
		class="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/60 px-4 py-5 text-center text-xs text-zinc-500"
		data-ad-slot="overview-footer"
	>
		Overview Footer Ad Slot — Always below content, never inside the workout player.
	</aside>
</article>
