<script lang="ts">
	let {
		checked = $bindable(false),
		label,
		onchange
	}: {
		checked: boolean;
		label: string;
		onchange?: (next: boolean) => void;
	} = $props();

	function toggle() {
		checked = !checked;
		onchange?.(checked);
	}
</script>

<button
	type="button"
	role="switch"
	aria-checked={checked}
	aria-label={label}
	onclick={toggle}
	class="relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer"
	style="background-color: {checked ? 'var(--accent)' : 'var(--toggle-off)'};"
>
	<span
		class="inline-block h-[22px] w-[22px] rounded-full bg-white shadow-sm transition-transform duration-200"
		style="transform: translateX({checked ? '23px' : '3px'});"
	></span>
</button>
