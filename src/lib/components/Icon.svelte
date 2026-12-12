<script lang="ts">
	export type IconName =
		| 'chevron-left'
		| 'chevron-right'
		| 'check'
		| 'sound-on'
		| 'sound-off'
		| 'play'
		| 'pause'
		| 'skip'
		| 'close'
		| 'sun'
		| 'moon'
		| 'workouts'
		| 'timer'
		| 'settings'
		| 'info'
		| 'calendar'
		| 'flame'
		| 'plus'
		| 'minus';

	let {
		name,
		size = 20,
		class: className = ''
	}: {
		name: IconName;
		size?: number;
		class?: string;
	} = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.9"
	stroke-linecap="round"
	stroke-linejoin="round"
	class={className}
	aria-hidden="true"
>
	{#if name === 'chevron-left'}
		<path d="M15 18l-6-6 6-6" />
	{:else if name === 'chevron-right'}
		<path d="M9 18l6-6-6-6" />
	{:else if name === 'check'}
		<path d="M5 12.5l4.5 4.5L19 7.5" />
	{:else if name === 'sound-on'}
		<path d="M11 5L6 9H3v6h3l5 4V5z" />
		<path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
		<path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
	{:else if name === 'sound-off'}
		<path d="M11 5L6 9H3v6h3l5 4V5z" />
		<path d="M22 9l-6 6" />
		<path d="M16 9l6 6" />
	{:else if name === 'play'}
		<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" />
	{:else if name === 'pause'}
		<rect x="6" y="4" width="4" height="16" rx="1.2" fill="currentColor" stroke="none" />
		<rect x="14" y="4" width="4" height="16" rx="1.2" fill="currentColor" stroke="none" />
	{:else if name === 'skip'}
		<polygon points="5 5 15 12 5 19 5 5" fill="currentColor" stroke="none" />
		<rect x="17" y="5" width="2.2" height="14" rx="1" fill="currentColor" stroke="none" />
	{:else if name === 'close'}
		<path d="M18 6L6 18" />
		<path d="M6 6l12 12" />
	{:else if name === 'sun'}
		<circle cx="12" cy="12" r="4" />
		<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
	{:else if name === 'moon'}
		<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
	{:else if name === 'workouts'}
		<rect x="3" y="4" width="18" height="16" rx="3" />
		<path d="M8 9h8M8 13h5" />
	{:else if name === 'timer'}
		<circle cx="12" cy="13" r="8" />
		<path d="M12 9v4l2.5 2.5" />
		<path d="M9 2h6" />
	{:else if name === 'settings'}
		<circle cx="12" cy="12" r="3" />
		<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
	{:else if name === 'info'}
		<circle cx="12" cy="12" r="9" />
		<path d="M12 16v-4" />
		<path d="M12 8h.01" />
	{:else if name === 'calendar'}
		<rect x="3" y="4" width="18" height="17" rx="3" />
		<path d="M16 2v4M8 2v4M3 10h18" />
	{:else if name === 'flame'}
		<path d="M12 3c.5 3.5-2.5 5.5-2.5 8.5a4.5 4.5 0 0 0 9 0c0-3-2-5.5-3.5-7-.5 1.5-1.5 2-2.5 2 .5-1.5.5-2.5-.5-3.5z" />
	{:else if name === 'plus'}
		<path d="M12 5v14M5 12h14" />
	{:else if name === 'minus'}
		<path d="M5 12h14" />
	{/if}
</svg>
