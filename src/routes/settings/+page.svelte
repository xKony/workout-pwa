<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { AudioMode, ThemePreference } from '$lib/engine/types';
	import {
		DEFAULT_PREFERENCES,
		exportBackupCode,
		getPreferences,
		importBackupCode,
		resetAllProgress,
		savePreferences
	} from '$lib/engine/storage';
	import { downloadDailyReminderIcs } from '$lib/engine/reminder';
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
	let reminderTime = $state(DEFAULT_PREFERENCES.reminderTime);
	let reminderAdded = $state(false);

	let backupCopied = $state(false);
	let showRestoreBox = $state(false);
	let restoreInput = $state('');
	let restoreStatus = $state<'idle' | 'ok' | 'error'>('idle');

	let confirmingReset = $state(false);
	let resetDone = $state(false);

	const THEME_OPTIONS: Array<{ id: ThemePreference; label: string }> = [
		{ id: 'light', label: 'Light' },
		{ id: 'dark', label: 'Dark' },
		{ id: 'system', label: 'Auto' }
	];

	let activeThemeIndex = $derived(
		Math.max(0, THEME_OPTIONS.findIndex((o) => o.id === themeStore.preference))
	);

	onMount(async () => {
		const prefs = await getPreferences();
		beepsEnabled = prefs.audioMode === 'beeps' || prefs.audioMode === 'both';
		voiceEnabled = prefs.audioMode === 'voice' || prefs.audioMode === 'both';
		hapticsEnabled = prefs.hapticsEnabled;
		countdownSec = prefs.countdownSec;
		hiitWorkSec = prefs.hiitWorkSec;
		hiitRestSec = prefs.hiitRestSec;
		hiitRounds = prefs.hiitRounds;
		reminderTime = prefs.reminderTime;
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

	function handleReminderTimeChange() {
		void savePreferences({ reminderTime });
	}

	function handleAddReminder() {
		void savePreferences({ reminderTime });
		const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
		downloadDailyReminderIcs({
			time: reminderTime,
			title: 'Daily Workout',
			url: appUrl
		});
		reminderAdded = true;
		setTimeout(() => (reminderAdded = false), 3000);
	}

	async function handleCopyBackup() {
		const code = await exportBackupCode();
		try {
			await navigator.clipboard.writeText(code);
			backupCopied = true;
			setTimeout(() => (backupCopied = false), 2600);
		} catch {
			// Fallback: open restore box pre-filled so user can copy manually
			showRestoreBox = true;
			restoreInput = code;
		}
	}

	async function handleRestoreBackup() {
		const ok = await importBackupCode(restoreInput);
		restoreStatus = ok ? 'ok' : 'error';
		if (ok) {
			const prefs = await getPreferences();
			themeStore.set(prefs.theme);
			reminderTime = prefs.reminderTime;
			setTimeout(() => {
				showRestoreBox = false;
				restoreInput = '';
				restoreStatus = 'idle';
			}, 1800);
		}
	}

	async function handleResetAll() {
		await resetAllProgress();
		confirmingReset = false;
		resetDone = true;
		setTimeout(() => (resetDone = false), 2500);
	}
</script>

<svelte:head>
	<title>Settings — Workouts</title>
</svelte:head>

<div class="flex min-h-0 flex-1 flex-col">
	<!-- Native iOS Back Navigation -->
	<header
		class="shrink-0 flex items-center justify-between border-b px-4 pb-3 safe-top"
		style="background-color: var(--bg-app); border-color: var(--border);"
	>
		<a
			href={resolve('/')}
			class="pressable-icon flex items-center gap-0.5 py-1 pr-2 text-[15px] font-medium"
			style="color: var(--accent);"
		>
			<Icon name="chevron-left" size={20} />
			<span>Workouts</span>
		</a>

		<h1 class="text-[16px] font-semibold" style="color: var(--text-primary);">Settings</h1>

		<div class="w-20"></div>
	</header>

	<main class="min-h-0 flex-1 overflow-y-auto px-5 py-6 safe-bottom space-y-6">
		<!-- Appearance with Sliding Native iOS Segmented Indicator -->
		<section class="space-y-2.5">
			<h2 class="px-1 text-[13px] font-semibold" style="color: var(--text-secondary);">
				Appearance
			</h2>
			<div
				class="relative grid grid-cols-3 rounded-xl p-1"
				style="background-color: var(--bg-subtle);"
				role="radiogroup"
				aria-label="Theme preference"
			>
				<div
					class="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg"
					style="background-color: var(--bg-surface); box-shadow: 0 1px 4px rgba(0,0,0,0.09); transform: translateX({activeThemeIndex * 100}%); transition: transform 240ms var(--ease-out-expo);"
				></div>
				{#each THEME_OPTIONS as opt (opt.id)}
					{@const active = themeStore.preference === opt.id}
					<button
						type="button"
						role="radio"
						aria-checked={active}
						onclick={() => setTheme(opt.id)}
						class="relative z-10 rounded-lg py-2 text-[14px] font-semibold transition-colors cursor-pointer"
						style="color: {active ? 'var(--text-primary)' : 'var(--text-secondary)'};"
					>
						{opt.label}
					</button>
				{/each}
			</div>
		</section>

		<!-- Daily Reminder (Native Apple Calendar .ics) -->
		<section class="space-y-2.5">
			<h2 class="px-1 text-[13px] font-semibold" style="color: var(--text-secondary);">
				Daily Reminder
			</h2>
			<div
				class="rounded-2xl border p-4 space-y-3.5"
				style="background-color: var(--bg-surface); border-color: var(--border);"
			>
				<div class="flex items-center justify-between gap-3">
					<div>
						<div class="text-[15px] font-medium" style="color: var(--text-primary);">
							Reminder time
						</div>
						<div class="text-[12px]" style="color: var(--text-secondary);">
							Repeats every day in Apple Calendar
						</div>
					</div>
					<input
						type="time"
						bind:value={reminderTime}
						onchange={handleReminderTimeChange}
						aria-label="Daily reminder time"
						class="rounded-xl border px-3 py-1.5 text-[15px] font-semibold tabular-nums"
						style="background-color: var(--bg-subtle); border-color: var(--border); color: var(--text-primary);"
					/>
				</div>

				<button
					type="button"
					onclick={handleAddReminder}
					class="pressable w-full rounded-xl py-3 text-[14px] font-semibold cursor-pointer"
					style="background-color: var(--bg-tint); color: var(--accent);"
				>
					{reminderAdded ? 'Calendar invite ready ✓' : 'Add Daily Reminder to Calendar'}
				</button>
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
								class="pressable-icon flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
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
								class="pressable-icon flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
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
				<strong style="color: var(--text-primary);">Add to Home Screen</strong>. Adding to Home Screen also helps iPhone keep your streaks saved permanently.
			</div>
		</section>

		<!-- Progress: Backup, Restore & Reset -->
		<section class="space-y-2.5">
			<h2 class="px-1 text-[13px] font-semibold" style="color: var(--text-secondary);">
				Progress &amp; Backup
			</h2>
			<div
				class="divide-y rounded-2xl border overflow-hidden"
				style="background-color: var(--bg-surface); border-color: var(--border);"
			>
				<button
					type="button"
					onclick={handleCopyBackup}
					class="pressable flex w-full items-center justify-between px-4 py-3.5 text-left cursor-pointer"
					style="border-color: var(--border);"
				>
					<div>
						<div class="text-[15px] font-medium" style="color: var(--text-primary);">
							{backupCopied ? 'Backup code copied' : 'Copy backup code'}
						</div>
						<div class="text-[12px]" style="color: var(--text-secondary);">
							Save in Notes to restore on any iPhone
						</div>
					</div>
					<span class="text-[13px] font-semibold" style="color: var(--accent);">
						{backupCopied ? 'Copied' : 'Copy'}
					</span>
				</button>

				<div class="px-4 py-3.5" style="border-color: var(--border);">
					{#if showRestoreBox}
						<div class="space-y-2.5">
							<input
								type="text"
								bind:value={restoreInput}
								placeholder="Paste W1:... backup code"
								class="w-full rounded-xl border px-3 py-2.5 text-[13px]"
								style="background-color: var(--bg-subtle); border-color: var(--border); color: var(--text-primary);"
							/>
							{#if restoreStatus === 'error'}
								<p class="text-[12px] text-red-500">That backup code doesn't look valid.</p>
							{:else if restoreStatus === 'ok'}
								<p class="text-[12px]" style="color: var(--hold-accent);">Progress restored!</p>
							{/if}
							<div class="grid grid-cols-2 gap-2">
								<button
									type="button"
									onclick={() => {
										showRestoreBox = false;
										restoreStatus = 'idle';
									}}
									class="pressable rounded-xl border py-2 text-[14px] font-semibold cursor-pointer"
									style="border-color: var(--border); color: var(--text-primary);"
								>
									Cancel
								</button>
								<button
									type="button"
									onclick={handleRestoreBackup}
									class="pressable rounded-xl py-2 text-[14px] font-semibold cursor-pointer"
									style="background-color: var(--accent); color: var(--accent-fg);"
								>
									Restore
								</button>
							</div>
						</div>
					{:else}
						<button
							type="button"
							onclick={() => (showRestoreBox = true)}
							class="pressable flex w-full items-center justify-between text-left cursor-pointer"
						>
							<span class="text-[15px] font-medium" style="color: var(--text-primary);">
								Restore from backup code
							</span>
							<span style="color: var(--text-tertiary);">
								<Icon name="chevron-right" size={17} />
							</span>
						</button>
					{/if}
				</div>

				<div class="px-4 py-3.5" style="border-color: var(--border);">
					{#if confirmingReset}
						<div class="space-y-3">
							<p class="text-[14px]" style="color: var(--text-primary);">
								Clear all completed days and streaks?
							</p>
							<div class="grid grid-cols-2 gap-2.5">
								<button
									type="button"
									onclick={() => (confirmingReset = false)}
									class="pressable rounded-xl border py-2.5 text-[14px] font-semibold cursor-pointer"
									style="border-color: var(--border); color: var(--text-primary);"
								>
									Cancel
								</button>
								<button
									type="button"
									onclick={handleResetAll}
									class="pressable rounded-xl bg-red-500 py-2.5 text-[14px] font-semibold text-white cursor-pointer"
								>
									Reset All
								</button>
							</div>
						</div>
					{:else}
						<button
							type="button"
							onclick={() => (confirmingReset = true)}
							class="pressable w-full text-left text-[15px] font-medium text-red-500 cursor-pointer"
						>
							{resetDone ? 'Progress cleared' : 'Reset all progress'}
						</button>
					{/if}
				</div>
			</div>
		</section>
	</main>
</div>
