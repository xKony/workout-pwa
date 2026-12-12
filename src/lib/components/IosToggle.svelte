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
	class="ios-switch relative inline-flex h-[28px] w-[48px] shrink-0 items-center rounded-full cursor-pointer"
	data-checked={checked ? 'true' : 'false'}
	style="background-color: {checked ? 'var(--accent)' : 'var(--toggle-off)'};"
>
	<span class="ios-switch-thumb inline-block h-[22px] rounded-full bg-white shadow-sm"></span>
</button>

<style>
	.ios-switch {
		transition: background-color 200ms var(--ease-out-expo);
	}
	.ios-switch-thumb {
		width: 22px;
		transform: translateX(3px);
		transition:
			transform 220ms var(--ease-out-expo),
			width 140ms var(--ease-out-expo);
	}
	.ios-switch[data-checked='true'] .ios-switch-thumb {
		transform: translateX(23px);
	}
	.ios-switch:active .ios-switch-thumb {
		width: 26px;
	}
	.ios-switch[data-checked='true']:active .ios-switch-thumb {
		transform: translateX(19px);
	}
	@media (prefers-reduced-motion: reduce) {
		.ios-switch:active .ios-switch-thumb {
			width: 22px;
		}
		.ios-switch[data-checked='true']:active .ios-switch-thumb {
			transform: translateX(23px);
		}
	}
</style>
