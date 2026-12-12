<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { AudioMode, ThemePreference } from '$lib/engine/types';
	import {
		DEFAULT_PREFERENCES,
		getPreferences,
		resetProgramProgress,
		savePreferences
	} from '$lib/engine/storage';
	import { PROGRAMS } from '$lib/programs/registry';
	import { themeStore } from '$lib/theme.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import IosToggle from '$lib/components/IosToggle.svelte';

	let beepsEnabled = $state(true);
	let voiceEnabled = $state(false);
	let hapticsEnabled = $state(DEFAULT_PREFERENCES.hapticsEnabled);
	let countdownSec = $state(DEFAULT_PREFERENCES.countdownSec);
	let hiitWorkSec = $state(DEFAULT_PREFERENCES.hiitWorkSec);
	let hiitRestSec = $state(DEFAULT_PREFERENCES.hiitRestSec);
	let hiitRounds = $state(DEFAULT_PREFERENCES.hiitRounds);

	let confirmingReset = $state(false);
	let resetDone = $state(false);

	onMount(async () => {
		const prefs = await getPreferences();
		beepsEnabled = prefs.audioMode === 'beeps' || prefs.audioMode === 'both';
		voiceEnabled = prefs.audioMode === 'voice' || prefs.audioMode === 'both';
		hapticsEnabled = prefs.hapticsEnabled;
		countdownSec = prefs.countdownSec;
		hiitWorkSec = prefs.hiitWorkSec;
		hiitRestSec = prefs.hiitRestSec;
		hiitRounds = prefs.hiitRounds;
	});

	function persistAudio() {
		const next: AudioMode =
			beepsEnabled && voiceEnabled
				? 'both'
				: beepsEnabled
					? 'beeps'
					: voiceEnabled
						? 'voice'
						: 'mute';
		void savePreferences({ audioMode: next });
	}

	function persistHaptics() {
		void savePreferences({ hapticsEnabled });
	}

	function setTheme(pref: ThemePreference) {
		themeStore.set(pref);
	}

	function stepTimer(field: 'countdown' | 'work' | 'rest' | 'rounds', delta: number) {
		if (field === 'countdown') countdownSec = Math.max(0, Math.min(15, countdownSec + delta));
		if (field === 'work') hiitWorkSec = Math.max(5, Math.min(180, hiitWorkSec + delta));
		if (field === 'rest') hiitRestSec = Math.max(5, Math.min(120, hiitRestSec + delta));
		if (field === 'rounds') hiitRounds = Math.max(1, Math.min(30, hiitRounds + delta));
		void savePreferences({ countdownSec, hiitWorkSec, hiitRestSec, hiitRounds });
	}

	async function handleResetAll() {
		await Promise.all(PROGRAMS.map((p) => resetProgramProgress(p.id)));
		confirmingReset = false;
		resetDone = true;
		setTimeout(() => (resetDone = false), 2500);
	}
</script>

<svelte:head>
	<title>Settings — Workouts</title>
</svelte:head>

<div class="flex flex-1 flex-col">
	<!-- Native iOS Back Navigation -->
	<header
		class="sticky top-0 z-20 flex items-center justify-between border-b px-4 pb-3 safe-top"
		style="background-color: var(--bg-app); border-color: var(--border);"
	>
		<a
			href={resolve('/')}
			class="flex items-center gap-0.5 py-1 pr-2 text-[15px] font-medium"
			style="color: var(--accent);"
		>
			<Icon name="chevron-left" size={20} />
			<span>Workouts</span>
		</a>

		<h1 class="text-[16px] font-semibold" style="color: var(--text-primary);">Settings</h1>

		<div class="w-20"></div>
	</header>

	<main class="flex-1 px-5 py-6 safe-bottom space-y-6">
		<!-- Appearance (Light / Dark / Auto) -->
		<section class="space-y-2.5">
			<h2 class="px-1 text-[13px] font-semibold" style="color: var(--text-secondary);">
				Appearance
			</h2>
			<div
				class="grid grid-cols-3 gap-1 rounded-xl p-1"
				style="background-color: var(--bg-subtle);"
				role="radiogroup"
				aria-label="Theme preference"
			>
				{#each [
					{ id: 'light' as ThemePreference, label: 'Light' },
					{ id: 'dark' as ThemePreference, label: 'Dark' },
					{ id: 'system' as ThemePreference, label: 'Auto' }
				] as opt (opt.id)}
					{@const active = themeStore.preference === opt.id}
					<button
						type="button"
						role="radio"
						aria-checked={active}
						onclick={() => setTheme(opt.id)}
						class="rounded-lg py-2 text-[14px] font-semibold transition-all cursor-pointer"
						style={active
							? 'background-color: var(--bg-surface); color: var(--text-primary); box-shadow: 0 1px 4px rgba(0,0,0,0.08);'
							: 'color: var(--text-secondary);'}
					>
						{opt.label}
					</button>
				{/each}
			</div>
		</section>

		<!-- Sound & Coaching -->
		<section class="space-y-2.5">
			<h2 class="px-1 text-[13px] font-semibold" style="color: var(--text-secondary);">
				Sound &amp; Pacing
			</h2>
			<div
				class="divide-y rounded-2xl border overflow-hidden"
				style="background-color: var(--bg-surface); border-color: var(--border);"
			>
				<div class="flex items-center justify-between px-4 py-3.5" style="border-color: var(--border);">
					<div>
						<div class="text-[15px] font-medium" style="color: var(--text-primary);">Audio Beeps</div>
						<div class="text-[12px]" style="color: var(--text-secondary);">Crisp tones for reps and holds</div>
					</div>
					<IosToggle bind:checked={beepsEnabled} label="Audio Beeps" onchange={persistAudio} />
				</div>

				<div class="flex items-center justify-between px-4 py-3.5" style="border-color: var(--border);">
					<div>
						<div class="text-[15px] font-medium" style="color: var(--text-primary);">Voice Cues</div>
						<div class="text-[12px]" style="color: var(--text-secondary);">Spoken countdowns while training</div>
					</div>
					<IosToggle bind:checked={voiceEnabled} label="Voice Cues" onchange={persistAudio} />
				</div>

				<div class="flex items-center justify-between px-4 py-3.5" style="border-color: var(--border);">
					<div>
						<div class="text-[15px] font-medium" style="color: var(--text-primary);">Vibration</div>
						<div class="text-[12px]" style="color: var(--text-secondary);">Gentle taps on phase changes</div>
					</div>
					<IosToggle bind:checked={hapticsEnabled} label="Vibration" onchange={persistHaptics} />
				</div>
			</div>
		</section>

		<!-- Timer Settings -->
		<section class="space-y-2.5">
			<h2 class="px-1 text-[13px] font-semibold" style="color: var(--text-secondary);">
				Timer
			</h2>
			<div
				class="divide-y rounded-2xl border overflow-hidden"
				style="background-color: var(--bg-surface); border-color: var(--border);"
			>
				{#each [
					{ key: 'countdown' as const, label: 'Start Countdown', sub: 'Prep time before Day starts', value: `${countdownSec}s`, step: 1 },
					{ key: 'work' as const, label: 'HIIT Work', sub: 'Default active interval', value: `${hiitWorkSec}s`, step: 5 },
					{ key: 'rest' as const, label: 'HIIT Rest', sub: 'Default rest interval', value: `${hiitRestSec}s`, step: 5 },
					{ key: 'rounds' as const, label: 'HIIT Rounds', sub: 'Default number of rounds', value: String(hiitRounds), step: 1 }
				] as row (row.key)}
					<div class="flex items-center justify-between px-4 py-3" style="border-color: var(--border);">
						<div>
							<div class="text-[15px] font-medium" style="color: var(--text-primary);">{row.label}</div>
							<div class="text-[12px]" style="color: var(--text-secondary);">{row.sub}</div>
						</div>
						<div class="flex items-center gap-2.5">
							<button
								type="button"
								onclick={() => stepTimer(row.key, -row.step)}
								class="flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
								style="background-color: var(--bg-tint); color: var(--accent);"
								aria-label="Decrease {row.label}"
							>
								<Icon name="minus" size={15} />
							</button>
							<span class="w-10 text-center text-[14px] font-semibold tabular-nums" style="color: var(--text-primary);">
								{row.value}
							</span>
							<button
								type="button"
								onclick={() => stepTimer(row.key, row.step)}
								class="flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
								style="background-color: var(--bg-tint); color: var(--accent);"
								aria-label="Increase {row.label}"
							>
								<Icon name="plus" size={15} />
							</button>
						</div>
					</div>
				{/each}
			</div>
		</section>

		<!-- iPhone Home Screen Tip -->
		<section class="space-y-2.5">
			<h2 class="px-1 text-[13px] font-semibold" style="color: var(--text-secondary);">
				Use on iPhone
			</h2>
			<div
				class="rounded-2xl border px-4 py-3.5 text-[13px] leading-relaxed"
				style="background-color: var(--bg-surface); border-color: var(--border); color: var(--text-secondary);"
			>
				Open in Safari, tap <strong style="color: var(--text-primary);">Share</strong>, then choose
				<strong style="color: var(--text-primary);">Add to Home Screen</strong>. Your workouts and progress stay saved on your phone—even without signal.
			</div>
		</section>

		<!-- Progress Reset -->
		<section class="space-y-2.5">
			<h2 class="px-1 text-[13px] font-semibold" style="color: var(--text-secondary);">
				Progress
			</h2>
			<div
				class="rounded-2xl border px-4 py-3.5"
				style="background-color: var(--bg-surface); border-color: var(--border);"
			>
				{#if confirmingReset}
					<div class="space-y-3">
						<p class="text-[14px]" style="color: var(--text-primary);">
							Clear all completed days and streaks?
						</p>
						<div class="grid grid-cols-2 gap-2.5">
							<button
								type="button"
								onclick={() => (confirmingReset = false)}
								class="rounded-xl border py-2.5 text-[14px] font-semibold cursor-pointer"
								style="border-color: var(--border); color: var(--text-primary);"
							>
								Cancel
							</button>
							<button
								type="button"
								onclick={handleResetAll}
								class="rounded-xl bg-red-500 py-2.5 text-[14px] font-semibold text-white cursor-pointer"
							>
								Reset All
							</button>
						</div>
					</div>
				{:else}
					<button
						type="button"
						onclick={() => (confirmingReset = true)}
						class="w-full text-left text-[15px] font-medium text-red-500 cursor-pointer"
					>
						{resetDone ? 'Progress cleared' : 'Reset all progress'}
					</button>
				{/if}
			</div>
		</section>
	</main>
</div>
