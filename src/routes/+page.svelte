<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { PROGRAMS, estimateSessionMinutes, getDaySchedule } from '$lib/programs/registry';
	import { getAllProgress } from '$lib/engine/storage';
	import type { ProgramProgress } from '$lib/engine/types';
	import IosInstallBanner from '$lib/components/IosInstallBanner.svelte';

	let progressMap = $state<Record<string, ProgramProgress>>({});

	onMount(async () => {
		progressMap = await getAllProgress();
	});
</script>

<svelte:head>
	<title>Workout PWA — Free Offline Bodyweight &amp; A6W Programs</title>
	<meta
		name="description"
		content="Zero login, zero paywall, press Start in 2 seconds. Offline-first Aerobic Weider 6 (A6W), 7-Minute Workout, 100 Pushups, and HIIT Timer with audio pacing and Screen Wake Lock."
	/>
</svelte:head>

<div class="space-y-8">
	<IosInstallBanner />

	<!-- Hero -->
	<section class="space-y-4 pt-2">
		<div class="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-3 py-1 text-xs text-sky-400">
			<span class="h-1.5 w-1.5 rounded-full bg-emerald-400"></span>
			Zero Login · Zero Paywall · Works 100% Offline
		</div>

		<h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50 leading-tight">
			Press Start in 2 seconds.<br />
			<span class="text-zinc-400">No quizzes. No \$9.99/week traps.</span>
		</h1>

		<p class="max-w-2xl text-sm sm:text-base text-zinc-400 leading-relaxed">
			Structured bodyweight programs powered by synthesized WebAudio pacing, Screen Wake Lock,
			kilobyte-sized SVG form animations, and OLED dark mode built to sip battery.
		</p>
	</section>

	<!-- Program Cards -->
	<section class="grid grid-cols-1 sm:grid-cols-2 gap-4" aria-label="Available Workout Programs">
		{#each PROGRAMS as program (program.id)}
			{@const progState = progressMap[program.id]}
			{@const doneCount = progState?.completedDays.length ?? 0}
			{@const nextDay = Math.min(program.schedule.length, doneCount + 1)}
			{@const daySched = getDaySchedule(program, nextDay)}
			{@const estMins = estimateSessionMinutes(program, daySched)}

			<a
				href={resolve('/[slug]', { slug: program.slug })}
				class="group flex flex-col justify-between rounded-3xl border border-zinc-800 bg-zinc-950 p-5 transition hover:border-sky-500/60"
			>
				<div class="space-y-3">
					<div class="flex items-center justify-between gap-2 text-xs">
						<span class="rounded-full border border-zinc-800 bg-black px-2.5 py-0.5 font-medium text-sky-400">
							{program.badge}
						</span>
						<span class="font-mono text-zinc-400 tabular-nums">
							{#if doneCount > 0}
								<span class="text-emerald-400">{doneCount}/{program.schedule.length} days</span>
							{:else}
								~{estMins} min
							{/if}
						</span>
					</div>

					<div>
						<h2 class="text-lg font-bold text-zinc-50 group-hover:text-sky-400 transition">
							{program.name}
						</h2>
						<p class="mt-1 text-xs sm:text-sm text-zinc-400 leading-relaxed">
							{program.tagline}
						</p>
					</div>
				</div>

				<div class="mt-5 flex items-center justify-between border-t border-zinc-900 pt-3.5 text-xs">
					<span class="font-mono text-zinc-500">/{program.slug}</span>
					<span class="font-semibold text-sky-400 group-hover:translate-x-0.5 transition">
						{doneCount > 0 ? `Continue Day ${nextDay} →` : 'Open Program →'}
					</span>
				</div>
			</a>
		{/each}
	</section>

	<!-- Technical Highlights -->
	<section class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
		<div class="rounded-2xl border border-zinc-900 bg-zinc-950/70 p-4 space-y-1">
			<div class="font-semibold text-zinc-100">Audio-First Pacing</div>
			<p class="text-zinc-400 leading-relaxed">
				Synthesized WebAudio tones and optional voice cues pace every 3-second A6W hold so you don't stare at your phone on the floor.
			</p>
		</div>
		<div class="rounded-2xl border border-zinc-900 bg-zinc-950/70 p-4 space-y-1">
			<div class="font-semibold text-zinc-100">Engineered for Battery</div>
			<p class="text-zinc-400 leading-relaxed">
				True black OLED UI, zero video streaming, and a 1Hz state machine with GPU CSS transitions keep your phone cool.
			</p>
		</div>
		<div class="rounded-2xl border border-zinc-900 bg-zinc-950/70 p-4 space-y-1">
			<div class="font-semibold text-zinc-100">Private &amp; Local-First</div>
			<p class="text-zinc-400 leading-relaxed">
				All streaks and session history live in IndexedDB on your device. Works in parks, basements, and airplane mode.
			</p>
		</div>
	</section>
</div>
