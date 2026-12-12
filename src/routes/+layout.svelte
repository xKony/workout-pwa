<script lang="ts">
	import '../app.css';
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { getPreferences, requestPersistentStorage } from '$lib/engine/storage';
	import { themeStore } from '$lib/theme.svelte';

	let { children }: { children: Snippet } = $props();

	onMount(async () => {
		themeStore.init();
		void requestPersistentStorage();
		const prefs = await getPreferences();
		themeStore.init(prefs.theme);
	});
</script>

<div
	class="flex min-h-dvh w-full justify-center sm:h-dvh sm:overflow-hidden sm:py-4"
	style="background-color: var(--bg-backdrop);"
>
	<div
		class="app-shell flex h-dvh w-full max-w-[430px] flex-col overflow-hidden sm:h-[calc(100dvh-2rem)] sm:rounded-[32px]"
	>
		{@render children()}
	</div>
</div>
