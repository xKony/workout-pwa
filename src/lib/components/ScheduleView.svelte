<script lang="ts">
	import { onMount } from 'svelte';
	import type { ProgramConfig } from '$lib/engine/types';
	import Icon from './Icon.svelte';

	let {
		program,
		selectedDay,
		completedDays,
		onSelectDay,
		onClose
	}: {
		program: ProgramConfig;
		selectedDay: number;
		completedDays: Set<number>;
		onSelectDay: (day: number) => void;
		onClose: () => void;
	} = $props();

	onMount(() => {
		const prev = document.body.style.overflow;
		document.body.style.overflow = 'hidden';
		return () => {
			document.body.style.overflow = prev;
		};
	});

	let currentRow = $derived(
		program.schedule.find((s) => s.day === selectedDay) ?? program.schedule[0]
	);

	function pick(day: number) {
		onSelectDay(day);
		onClose();
	}
</script>

<div
	class="backdrop-enter fixed inset-0 z-40 flex justify-center"
	style="background-color: var(--bg-backdrop);"
	role="dialog"
	aria-modal="true"
	aria-label="{program.name} Schedule"
>
	<div class="sheet-enter app-shell flex h-dvh w-full max-w-[430px] flex-col sm:my-4 sm:h-[calc(100dvh-2rem)] sm:rounded-[32px] overflow-hidden">
		<!-- iOS Header -->
		<header
			class="flex items-center justify-between px-4 pb-3 safe-top border-b"
			style="border-color: var(--border);"
		>
			<button
				type="button"
				onclick={onClose}
				class="flex items-center gap-0.5 py-1 pr-2 text-[15px] font-medium cursor-pointer"
				style="color: var(--accent);"
			>
				<Icon name="chevron-left" size={20} />
				<span>{program.shortName}</span>
			</button>

			<h2 class="text-[16px] font-semibold" style="color: var(--text-primary);">Schedule</h2>

			<span class="w-16 text-right text-[13px] tabular-nums" style="color: var(--text-secondary);">
				{completedDays.size}/{program.schedule.length}
			</span>
		</header>

		<!-- Scrollable Schedule Content -->
		<div class="flex-1 overflow-y-auto px-5 py-5 space-y-6">
			<!-- Selected Day Summary -->
			<div
				class="flex items-center justify-between rounded-2xl px-4 py-3.5"
				style="background-color: var(--bg-tint);"
			>
				<div>
					<div class="text-[15px] font-semibold" style="color: var(--text-primary);">
						Day {currentRow.day}
					</div>
					<div class="text-[13px] tabular-nums" style="color: var(--text-secondary);">
						{#if program.mode === 'rep-hold'}
							{currentRow.sets} {currentRow.sets === 1 ? 'set' : 'sets'} · {currentRow.reps} reps per move
						{:else}
							{currentRow.sets} {currentRow.sets === 1 ? 'round' : 'rounds'} · {program.exercises.length} moves
						{/if}
					</div>
				</div>
				{#if completedDays.has(currentRow.day)}
					<span
						class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-medium"
						style="background-color: var(--accent); color: var(--accent-fg);"
					>
						<Icon name="check" size={13} />
						Done
					</span>
				{/if}
			</div>

			<!-- Clean 7-Column Calendar Grid -->
			<div class="space-y-3">
				<div class="flex items-center justify-between">
					<h3 class="text-[14px] font-semibold" style="color: var(--text-primary);">
						Choose a day
					</h3>
					<span class="text-[12px]" style="color: var(--text-secondary);">
						Tap to select
					</span>
				</div>

				<div class="grid grid-cols-7 gap-2">
					{#each program.schedule as item (item.day)}
						{@const isSelected = item.day === selectedDay}
						{@const isDone = completedDays.has(item.day)}
						<button
							type="button"
							onclick={() => pick(item.day)}
							class="pressable flex flex-col items-center justify-center rounded-xl py-2.5 text-[13px] font-semibold tabular-nums cursor-pointer"
							style={isSelected
								? 'background-color: var(--accent); color: var(--accent-fg);'
								: isDone
									? 'background-color: var(--bg-tint); color: var(--accent);'
									: 'background-color: var(--bg-subtle); color: var(--text-primary);'}
							aria-label="Day {item.day}{isDone ? ' completed' : ''}"
						>
							{#if isDone && !isSelected}
								<Icon name="check" size={15} />
							{:else}
								{item.day}
							{/if}
						</button>
					{/each}
				</div>
			</div>

			<!-- Full Breakdown List -->
			<div class="space-y-2 pb-4">
				<h3 class="text-[14px] font-semibold" style="color: var(--text-primary);">
					All days
				</h3>
				<div class="space-y-2">
					{#each program.schedule as row (row.day)}
						{@const isSelected = row.day === selectedDay}
						{@const isDone = completedDays.has(row.day)}
						<button
							type="button"
							onclick={() => pick(row.day)}
							class="flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer"
							style={isSelected
								? 'background-color: var(--bg-tint); border-color: transparent;'
								: 'background-color: var(--bg-surface); border-color: var(--border);'}
						>
							<div class="flex items-center gap-3">
								<span class="text-[14px] font-semibold tabular-nums" style="color: var(--text-primary);">
									Day {row.day}
								</span>
								<span class="text-[13px] tabular-nums" style="color: var(--text-secondary);">
									{row.sets} {row.sets === 1 ? 'set' : 'sets'} · {row.reps} {program.mode === 'rep-hold' ? 'reps' : 'moves'}
								</span>
							</div>
							{#if isDone}
								<span style="color: var(--accent);">
									<Icon name="check" size={17} />
								</span>
							{:else if isSelected}
								<span class="text-[12px] font-semibold" style="color: var(--accent);">Selected</span>
							{/if}
						</button>
					{/each}
				</div>
			</div>
		</div>
	</div>
</div>
