<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { PROGRAMS, estimateSessionMinutes, getDaySchedule } from '$lib/programs/registry';
	import { getAllProgress, getPreferences, savePreferences } from '$lib/engine/storage';
	import type { ProgramProgress } from '$lib/engine/types';
	import Icon from '$lib/components/Icon.svelte';
	import IosInstallBanner from '$lib/components/IosInstallBanner.svelte';
	import OnboardingView from '$lib/components/OnboardingView.svelte';

	const ONBOARDING_KEY = 'workouts-onboarded';

	let hydrated = $state(false);
	let showOnboarding = $state(false);
	let preferredIds = $state<string[]>([]);
	let progressMap = $state<Record<string, ProgramProgress>>({});

	onMount(async () => {
		const localOnboarded = localStorage.getItem(ONBOARDING_KEY) === '1';
		const [progMap, prefs] = await Promise.all([getAllProgress(), getPreferences()]);
		progressMap = progMap;
		preferredIds = prefs.preferredPrograms ?? [];

		const hasAnyProgress = Object.values(progMap).some((p) => p.completedDays.length > 0);
		showOnboarding = !localOnboarded && !prefs.onboardingComplete && !hasAnyProgress;
		hydrated = true;
	});

	let orderedPrograms = $derived.by(() => {
		if (preferredIds.length === 0) return PROGRAMS;
		const prefSet = new Set(preferredIds);
		return [
			...PROGRAMS.filter((p) => prefSet.has(p.id)),
			...PROGRAMS.filter((p) => !prefSet.has(p.id))
		];
	});

	let totalCompletedSessions = $derived(
		Object.values(progressMap).reduce((sum, p) => sum + p.completedDays.length, 0)
	);

	async function completeOnboarding(selectedIds: string[]) {
		try {
			localStorage.setItem(ONBOARDING_KEY, '1');
		} catch {
			// ignore
		}
		preferredIds = selectedIds;
		showOnboarding = false;
		await savePreferences({
			onboardingComplete: true,
			preferredPrograms: selectedIds
		});

		// If the user picked one specific workout, drop them straight into it
		if (selectedIds.length === 1) {
			const picked = PROGRAMS.find((p) => p.id === selectedIds[0]);
			if (picked) {
				await goto(resolve('/[slug]', { slug: picked.slug }));
			}
		}
	}

	async function skipOnboarding() {
		try {
			localStorage.setItem(ONBOARDING_KEY, '1');
		} catch {
			// ignore
		}
		showOnboarding = false;
		await savePreferences({ onboardingComplete: true });
	}
</script>

<svelte:head>
	<title>Workouts</title>
	<meta
		name="description"
		content="Simple daily bodyweight workouts including A6W, 7-Minute Workout, 100 Pushups, and HIIT Timer."
	/>
</svelte:head>

{#if hydrated && showOnboarding}
	<OnboardingView programs={PROGRAMS} onComplete={completeOnboarding} onSkip={skipOnboarding} />
{:else}
	<div class="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto">
		<main class="flex-1 px-5 pb-6 safe-top space-y-6">
			<!-- Clean Native iOS Large Header + Settings Button -->
			<header class="flex items-center justify-between pt-2">
				<div>
					<h1 class="text-[28px] font-bold tracking-tight" style="color: var(--text-primary);">
						Workouts
					</h1>
					<p class="mt-0.5 text-[14px]" style="color: var(--text-secondary);">
						{#if totalCompletedSessions > 0}
							{totalCompletedSessions} {totalCompletedSessions === 1 ? 'session' : 'sessions'} completed
						{:else}
							Choose a routine to begin.
						{/if}
					</p>
				</div>

				<a
					href={resolve('/settings')}
					class="pressable-icon flex h-10 w-10 items-center justify-center rounded-full border"
					style="background-color: var(--bg-surface); border-color: var(--border); color: var(--text-primary);"
					aria-label="Settings"
				>
					<Icon name="settings" size={19} />
				</a>
			</header>

			<!-- Clean Pop-In iOS Program List -->
			<section class="space-y-3" aria-label="Workout programs">
				{#each orderedPrograms as program, index (program.id)}
					{@const progState = progressMap[program.id]}
					{@const doneCount = progState?.completedDays.length ?? 0}
					{@const nextDay = Math.min(program.schedule.length, doneCount + 1)}
					{@const daySched = getDaySchedule(program, nextDay)}
					{@const estMins = estimateSessionMinutes(program, daySched)}
					{@const isFeatured = index === 0 && doneCount === 0}

					<a
						href={resolve('/[slug]', { slug: program.slug })}
						class="pressable tile-pop flex items-center justify-between gap-3.5 rounded-2xl border px-4 py-4"
						style="--stagger: {index * 35}ms; {isFeatured
							? 'background-color: var(--bg-tint); border-color: transparent;'
							: 'background-color: var(--bg-surface); border-color: var(--border);'}"
					>
						<div class="flex min-w-0 items-center gap-3.5">
							<div
								class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
								style={isFeatured
									? 'background-color: var(--accent); color: var(--accent-fg);'
									: 'background-color: var(--bg-tint); color: var(--accent);'}
							>
								<Icon
									name={program.customizable ? 'timer' : program.id === 'a6w' ? 'flame' : 'calendar'}
									size={20}
								/>
							</div>

							<div class="min-w-0">
								<div class="truncate text-[16px] font-semibold" style="color: var(--text-primary);">
									{program.name}
								</div>
								<div class="mt-0.5 truncate text-[13px] tabular-nums" style="color: var(--text-secondary);">
									{#if program.customizable}
										{program.tagline}
									{:else if doneCount > 0}
										Day {nextDay} of {program.schedule.length} · {estMins} min
									{:else}
										{program.badge} · {estMins} min
									{/if}
								</div>
							</div>
						</div>

						<span class="shrink-0" style="color: var(--text-tertiary);">
							<Icon name="chevron-right" size={18} />
						</span>
					</a>
				{/each}
			</section>

			<IosInstallBanner />
		</main>

		<!-- Reserved Bottom Banner Ad Space (kept clean & empty until ads are wired) -->
		<div
			class="min-h-[64px] w-full shrink-0 safe-bottom"
			data-ad-slot="home-bottom-banner"
			aria-hidden="true"
		></div>
	</div>
{/if}
