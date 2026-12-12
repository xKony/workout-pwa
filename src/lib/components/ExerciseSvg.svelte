<script lang="ts">
	import type { PlayerPhase, SvgPoseId } from '$lib/engine/types';

	let {
		pose,
		phase
	}: {
		pose: SvgPoseId;
		phase: PlayerPhase;
	} = $props();

	let engaged = $derived(phase === 'REP_UP' || phase === 'HOLD' || phase === 'WORK');
	let holding = $derived(phase === 'HOLD');
	let accentColor = $derived(
		holding ? '#22c55e' : phase === 'REST' || phase === 'SET_REST' ? '#71717a' : '#38bdf8'
	);

	let statusCaption = $derived.by(() => {
		if (phase === 'HOLD') return 'HOLD CORE TIGHT';
		if (phase === 'REP_UP') return 'LIFT & SQUEEZE';
		if (phase === 'REP_DOWN') return 'CONTROLLED LOWER';
		if (phase === 'WORK') return 'ACTIVE EFFORT';
		if (phase === 'REST' || phase === 'SET_REST') return 'RECOVER & BREATHE';
		if (phase === 'COUNTDOWN') return 'GET IN POSITION';
		return 'FORM PREVIEW';
	});
</script>

<div class="w-full select-none" aria-hidden="true">
	<svg viewBox="0 0 260 132" class="mx-auto h-32 w-full max-w-[280px] overflow-visible">
		<!-- Floor Mat -->
		<line x1="20" y1="112" x2="240" y2="112" stroke="#27272a" stroke-width="4" stroke-linecap="round" />

		{#if pose === 'a6w-ex1' || pose === 'a6w-ex2' || pose === 'a6w-ex3' || pose === 'a6w-ex4' || pose === 'a6w-ex5' || pose === 'a6w-ex6'}
			{@const torsoRot = engaged ? -22 : 0}
			{@const leg1Rot = engaged ? (pose === 'a6w-ex6' ? -32 : -58) : 0}
			{@const leg2Rot = engaged ? (pose === 'a6w-ex1' || pose === 'a6w-ex3' ? -8 : pose === 'a6w-ex6' ? -32 : -52) : 0}
			{@const handsBehindHead = pose === 'a6w-ex3' || pose === 'a6w-ex4' || pose === 'a6w-ex5'}

			{#if holding}
				<circle cx="128" cy="96" r="18" fill={accentColor} opacity="0.2" class="hold-pulse" />
			{/if}

			<!-- Pelvis pivot -->
			<circle cx="128" cy="100" r="5" fill={accentColor} />

			<!-- Torso + Head -->
			<g class="limb" style="transform-origin: 128px 100px; transform: rotate({torsoRot}deg);">
				<line x1="128" y1="100" x2="72" y2="96" stroke="#f4f4f5" stroke-width="6" stroke-linecap="round" />
				<circle cx="58" cy="91" r="10" fill="none" stroke="#f4f4f5" stroke-width="3.5" />
				{#if handsBehindHead}
					<polyline
						points="84,96 72,78 58,82"
						fill="none"
						stroke="#a1a1aa"
						stroke-width="4"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				{:else}
					<line
						x1="84"
						y1="96"
						x2="118"
						y2={engaged ? 78 : 96}
						stroke="#a1a1aa"
						stroke-width="4"
						stroke-linecap="round"
					/>
				{/if}
			</g>

			<!-- Secondary leg -->
			<g class="limb" style="transform-origin: 128px 100px; transform: rotate({leg2Rot}deg);">
				<line x1="128" y1="100" x2="194" y2="103" stroke="#71717a" stroke-width="5" stroke-linecap="round" />
			</g>

			<!-- Primary leg -->
			<g class="limb" style="transform-origin: 128px 100px; transform: rotate({leg1Rot}deg);">
				{#if pose === 'a6w-ex6'}
					<line x1="128" y1="100" x2="202" y2="98" stroke={accentColor} stroke-width="6" stroke-linecap="round" />
				{:else}
					<polyline
						points="128,100 164,78 194,96"
						fill="none"
						stroke={accentColor}
						stroke-width="6"
						stroke-linecap="round"
						stroke-linejoin="round"
					/>
				{/if}
			</g>
		{:else if pose === 'pushup'}
			{@const drop = engaged ? 16 : 0}
			<g class="limb" style="transform: translateY({drop}px);">
				<line x1="66" y1="70" x2="190" y2="100" stroke={accentColor} stroke-width="6" stroke-linecap="round" />
				<circle cx="52" cy="65" r="9.5" fill="none" stroke="#f4f4f5" stroke-width="3.5" />
			</g>
			<polyline
				points="80,{74 + drop} {engaged ? 68 : 78},{92 + drop / 2} 80,108"
				fill="none"
				stroke="#f4f4f5"
				stroke-width="5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else if pose === 'plank' || pose === 'side-plank'}
			{#if engaged}
				<circle cx="126" cy="84" r="18" fill={accentColor} opacity="0.18" class="hold-pulse" />
			{/if}
			<line x1="72" y1="80" x2="194" y2="102" stroke={accentColor} stroke-width="6" stroke-linecap="round" />
			<circle cx="58" cy="75" r="9.5" fill="none" stroke="#f4f4f5" stroke-width="3.5" />
			<polyline
				points="80,82 74,108 94,108"
				fill="none"
				stroke="#f4f4f5"
				stroke-width="5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else if pose === 'crunch'}
			{@const rot = engaged ? -34 : 0}
			<circle cx="128" cy="102" r="4.5" fill={accentColor} />
			<g class="limb" style="transform-origin: 128px 102px; transform: rotate({rot}deg);">
				<line x1="128" y1="102" x2="72" y2="98" stroke="#f4f4f5" stroke-width="6" stroke-linecap="round" />
				<circle cx="58" cy="92" r="9.5" fill="none" stroke="#f4f4f5" stroke-width="3.5" />
			</g>
			<polyline
				points="128,102 162,74 188,108"
				fill="none"
				stroke={accentColor}
				stroke-width="6"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else if pose === 'wall-sit'}
			<!-- Wall -->
			<line x1="88" y1="28" x2="88" y2="112" stroke="#3f3f46" stroke-width="5" stroke-linecap="round" />
			<circle cx="102" cy="40" r="9.5" fill="none" stroke="#f4f4f5" stroke-width="3.5" />
			<line x1="100" y1="50" x2="100" y2="82" stroke="#f4f4f5" stroke-width="6" stroke-linecap="round" />
			<polyline
				points="100,82 142,82 142,109"
				fill="none"
				stroke={accentColor}
				stroke-width="6"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else if pose === 'squat' || pose === 'lunge' || pose === 'step-up'}
			{@const dip = engaged ? 18 : 0}
			<g class="limb" style="transform: translateY({dip}px);">
				<circle cx="130" cy="34" r="9.5" fill="none" stroke="#f4f4f5" stroke-width="3.5" />
				<line x1="130" y1="44" x2="124" y2="74" stroke="#f4f4f5" stroke-width="6" stroke-linecap="round" />
				<line x1="128" y1="52" x2="162" y2={engaged ? 50 : 68} stroke="#a1a1aa" stroke-width="4.5" stroke-linecap="round" />
			</g>
			<polyline
				points="124,{74 + dip} {engaged ? 152 : 134},{90 + dip / 2} 126,109"
				fill="none"
				stroke={accentColor}
				stroke-width="6"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else if pose === 'tricep-dip'}
			{@const dip = engaged ? 14 : 0}
			<rect x="64" y="76" width="38" height="34" rx="4" fill="none" stroke="#3f3f46" stroke-width="3" />
			<g class="limb" style="transform: translateY({dip}px);">
				<circle cx="122" cy="48" r="9" fill="none" stroke="#f4f4f5" stroke-width="3.5" />
				<line x1="122" y1="58" x2="128" y2="86" stroke="#f4f4f5" stroke-width="6" stroke-linecap="round" />
				<line x1="128" y1="86" x2="188" y2="104" stroke={accentColor} stroke-width="6" stroke-linecap="round" />
			</g>
			<polyline
				points="122,{64 + dip} 102,{72 + dip / 2} 96,76"
				fill="none"
				stroke="#a1a1aa"
				stroke-width="5"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		{:else}
			<!-- Jumping Jacks / High Knees -->
			<g class="limb" style="transform: translateY({engaged ? -6 : 0}px);">
				<circle cx="130" cy="34" r="9.5" fill="none" stroke="#f4f4f5" stroke-width="3.5" />
				<line x1="130" y1="44" x2="130" y2="78" stroke="#f4f4f5" stroke-width="6" stroke-linecap="round" />
				<line
					x1="130"
					y1="52"
					x2={engaged ? 94 : 112}
					y2={engaged ? 28 : 72}
					stroke={accentColor}
					stroke-width="5"
					stroke-linecap="round"
				/>
				<line
					x1="130"
					y1="52"
					x2={engaged ? 166 : 148}
					y2={engaged ? 28 : 72}
					stroke={accentColor}
					stroke-width="5"
					stroke-linecap="round"
				/>
				<line
					x1="130"
					y1="78"
					x2={engaged ? 104 : 120}
					y2="109"
					stroke="#f4f4f5"
					stroke-width="5.5"
					stroke-linecap="round"
				/>
				<line
					x1="130"
					y1="78"
					x2={engaged ? 156 : 140}
					y2="109"
					stroke="#f4f4f5"
					stroke-width="5.5"
					stroke-linecap="round"
				/>
			</g>
		{/if}

		<!-- Phase label -->
		<text
			x="130"
			y="16"
			text-anchor="middle"
			fill="#a1a1aa"
			font-size="11"
			font-family="ui-monospace, SFMono-Regular, Menlo, monospace"
			letter-spacing="1.2"
		>
			{statusCaption}
		</text>
	</svg>
</div>

<style>
	.limb {
		transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1);
	}
	.hold-pulse {
		animation: holdPulse 1s ease-in-out infinite;
		transform-origin: center;
	}
	@keyframes holdPulse {
		0%,
		100% {
			opacity: 0.14;
		}
		50% {
			opacity: 0.32;
		}
	}
</style>
