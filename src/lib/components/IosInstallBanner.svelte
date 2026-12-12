<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from './Icon.svelte';

	const DISMISS_KEY = 'workouts-install-dismissed';
	let visible = $state(false);
	let isIos = $state(false);

	onMount(() => {
		const dismissed = localStorage.getItem(DISMISS_KEY) === '1';
		const isStandalone =
			window.matchMedia('(display-mode: standalone)').matches ||
			(navigator as unknown as { standalone?: boolean }).standalone === true;

		if (dismissed || isStandalone) return;

		isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
		// Show only on mobile devices where Home Screen install applies
		if (isIos || window.innerWidth < 768) {
			visible = true;
		}
	});

	function dismiss() {
		visible = false;
		try {
			localStorage.setItem(DISMISS_KEY, '1');
		} catch {
			// ignore
		}
	}
</script>

{#if visible}
	<aside
		class="flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm"
		style="background-color: var(--bg-surface); border-color: var(--border); box-shadow: var(--shadow-card);"
		aria-label="Add to Home Screen tip"
	>
		<div
			class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
			style="background-color: var(--accent); color: var(--accent-fg);"
		>
			<Icon name="info" size={14} />
		</div>
		<div class="min-w-0 flex-1 space-y-0.5">
			<div class="text-[13px] font-semibold" style="color: var(--text-primary);">
				Add to Home Screen
			</div>
			<p class="text-[12px] leading-snug" style="color: var(--text-secondary);">
				{#if isIos}
					Tap Share, then Add to Home Screen for instant fullscreen access.
				{:else}
					Install from your browser menu to open fullscreen anytime.
				{/if}
			</p>
		</div>
		<button
			type="button"
			onclick={dismiss}
			class="p-1 cursor-pointer"
			style="color: var(--text-tertiary);"
			aria-label="Dismiss tip"
		>
			<Icon name="close" size={16} />
		</button>
	</aside>
{/if}
