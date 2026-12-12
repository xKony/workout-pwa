<script lang="ts">
	import type { ProgramConfig } from '$lib/engine/types';
	import { estimateSessionMinutes, getDaySchedule } from '$lib/programs/registry';
	import Icon from './Icon.svelte';

	let {
		programs,
		onComplete,
		onSkip
	}: {
		programs: ProgramConfig[];
		onComplete: (selectedIds: string[]) => void;
		onSkip: () => void;
	} = $props();

	let selectedIds = $state<string[]>(['a6w']);

	function toggleProgram(id: string) {
		if (selectedIds.includes(id)) {
			selectedIds = selectedIds.filter((item) => item !== id);
		} else {
			selectedIds = [...selectedIds, id];
		}
	}

	function handleContinue() {
		onComplete(selectedIds);
	}

	let ctaLabel = $derived.by(() => {
		if (selectedIds.length === 1) {
			const match = programs.find((p) => p.id === selectedIds[0]);
			return match ? `Start ${match.shortName}` : 'Continue';
		}
		return selectedIds.length > 1 ? 'Continue' : 'Browse Workouts';
	});
</script>

<div class="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-6 pb-6 safe-top safe-bottom">
	<!-- Top Skip Row -->
	<div class="space-y-6 pt-1">
		<div class="flex items-center justify-between">
			<div class="h-1.5 flex-1 max-w-[140px] overflow-hidden rounded-full" style="background-color: var(--ring-track);">
				<div class="h-full w-1/2 rounded-full" style="background-color: var(--accent);"></div>
			</div>
			<button
				type="button"
				onclick={onSkip}
				class="pressable-icon py-1 pl-3 text-[15px] font-medium cursor-pointer"
				style="color: var(--text-secondary);"
			>
				Skip
			</button>
		</div>

		<header class="space-y-1.5">
			<h1 class="text-[28px] font-bold leading-tight tracking-tight" style="color: var(--text-primary);">
				What do you want to train?
			</h1>
			<p class="text-[15px]" style="color: var(--text-secondary);">
				Pick one or more routines to begin.
			</p>
		</header>

		<!-- Popping Selectable Workout Tiles -->
		<div class="space-y-2.5" role="group" aria-label="Choose workouts">
			{#each programs as program, index (program.id)}
				{@const selected = selectedIds.includes(program.id)}
				{@const sched = getDaySchedule(program, 1)}
				{@const mins = estimateSessionMinutes(program, sched)}

				<button
					type="button"
					onclick={() => toggleProgram(program.id)}
					aria-pressed={selected}
					class="pressable tile-pop flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-4 text-left cursor-pointer"
					style="--stagger: {index * 45}ms; {selected
						? 'background-color: var(--bg-tint); border-color: transparent;'
						: 'background-color: var(--bg-surface); border-color: var(--border);'}"
				>
					<div class="flex min-w-0 items-center gap-3.5">
						<div
							class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-200"
							style={selected
								? 'background-color: var(--accent); color: var(--accent-fg);'
								: 'background-color: var(--bg-subtle); color: var(--text-secondary);'}
						>
							<Icon
								name={program.customizable ? 'timer' : program.id === 'a6w' ? 'flame' : 'calendar'}
								size={19}
							/>
						</div>
						<div class="min-w-0">
							<div class="truncate text-[16px] font-semibold" style="color: var(--text-primary);">
								{program.name}
							</div>
							<div class="mt-0.5 truncate text-[13px] tabular-nums" style="color: var(--text-secondary);">
								{program.customizable ? program.tagline : `${program.badge} · ${mins} min`}
							</div>
						</div>
					</div>

					<span
						class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-all duration-200"
						style={selected
							? 'color: var(--accent); transform: scale(1); opacity: 1;'
							: 'color: var(--text-tertiary); transform: scale(0.8); opacity: 0;'}
					>
						<Icon name="check" size={19} />
					</span>
				</button>
			{/each}
		</div>
	</div>

	<!-- Primary Action -->
	<div class="pt-6">
		<button
			type="button"
			onclick={handleContinue}
			class="pressable w-full rounded-xl py-3.5 text-[16px] font-semibold cursor-pointer"
			style="background-color: var(--accent); color: var(--accent-fg);"
		>
			{ctaLabel}
		</button>
	</div>
</div>
