<script lang="ts">
	import { onMount } from 'svelte';

	const DISMISS_KEY = 'workout-pwa-install-dismissed';
	let visible = $state(false);
	let isIos = $state(false);

	onMount(() => {
		const dismissed = localStorage.getItem(DISMISS_KEY) === '1';
		const isStandalone =
			window.matchMedia('(display-mode: standalone)').matches ||
			(navigator as unknown as { standalone?: boolean }).standalone === true;

		if (dismissed || isStandalone) return;

		const ua = navigator.userAgent;
		isIos = /iPad|iPhone|iPod/.test(ua);
		visible = true;
	});

	function dismiss() {
		visible = false;
		try {
			localStorage.setItem(DISMISS_KEY, '1');
		} catch {
			// ignore storage errors
		}
	}
</script>

{#if visible}
	<aside
		class="rounded-2xl border border-zinc-800 bg-zinc-950 px-4 py-3 text-xs text-zinc-300 flex items-center justify-between gap-3"
		aria-label="Install app offline"
	>
		<div class="space-y-0.5">
			<div class="font-semibold text-zinc-100">Install for 100% offline workouts</div>
			{#if isIos}
				<p class="text-zinc-400">
					Tap <span class="font-medium text-zinc-200">Share</span> → <span class="font-medium text-zinc-200">Add to Home Screen</span> in Safari. Zero App Store, zero login.
				</p>
			{:else}
				<p class="text-zinc-400">
					Add to your Home Screen from your browser menu to launch fullscreen offline anytime.
				</p>
			{/if}
		</div>
		<button
			type="button"
			onclick={dismiss}
			class="shrink-0 rounded-lg border border-zinc-800 px-2.5 py-1.5 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100 cursor-pointer"
			aria-label="Dismiss install guide"
		>
			Dismiss
		</button>
	</aside>
{/if}
