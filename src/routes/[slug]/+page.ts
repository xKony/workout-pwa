import { error } from '@sveltejs/kit';
import { PROGRAMS, getProgramBySlug } from '$lib/programs/registry';
import type { EntryGenerator, PageLoad } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => {
	return PROGRAMS.map((p) => ({ slug: p.slug }));
};

export const load: PageLoad = ({ params }) => {
	const program = getProgramBySlug(params.slug);
	if (!program) {
		error(404, 'Workout program not found');
	}
	return { program };
};
