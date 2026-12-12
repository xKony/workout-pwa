<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';

	let { children }: { children: Snippet } = $props();
	let isOffline = $state(false);

	onMount(() => {
		const syncStatus = () => {
			isOffline = !navigator.onLine;
		};
		syncStatus();
		window.addEventListener('online', syncStatus);
		window.addEventListener('offline', syncStatus);
		return () => {
			window.removeEventListener('online', syncStatus);
			window.removeEventListener('offline', syncStatus);
		};
	});
</script>

<div class="min-h-dvh flex flex-col bg-black text-zinc-100">
	<header class="sticky top-0 z-30 border-b border-zinc-900 bg-black/90 backdrop-blur safe-top">
		<div class="mx-auto flex max-w-4xl items-center justify-between px-4 pb-3">
			<a href={resolve('/')} class="flex items-center gap-2.5 text-sm font-bold tracking-tight text-zinc-100">
				<img src="/icon.svg" alt="" class="h-7 w-7 rounded-lg" />
				<span>Workout PWA</span>
			</a>

			<nav class="flex items-center gap-3 text-xs text-zinc-400" aria-label="Programs">
				<a href={resolve('/[slug]', { slug: 'a6w' })} class="hover:text-zinc-100 transition">A6W</a>
				<a href={resolve('/[slug]', { slug: '7-minute-workout' })} class="hover:text-zinc-100 transition">7-Min</a>
				<a href={resolve('/[slug]', { slug: '100-pushups' })} class="hidden sm:inline hover:text-zinc-100 transition">Pushups</a>
				<a href={resolve('/[slug]', { slug: 'hiit-timer' })} class="hover:text-zinc-100 transition">HIIT</a>
				<span
					class="rounded-full border px-2 py-0.5 font-mono text-[11px] {isOffline
						? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
						: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'}"
				>
					{isOffline ? 'Offline Mode' : 'Offline Ready'}
				</span>
			</nav>
		</div>
	</header>

	<main class="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
		{@render children()}
	</main>

	<footer class="border-t border-zinc-900 py-6 text-center text-xs text-zinc-500 safe-bottom">
		<div class="mx-auto max-w-4xl px-4 space-y-1">
			<p>Zero login · Zero subscriptions · 100% offline IndexedDB &amp; Service Worker</p>
			<p class="text-zinc-600">OLED Dark Mode + CSS-driven animations for minimal battery usage</p>
		</div>
	</footer>
</div>
