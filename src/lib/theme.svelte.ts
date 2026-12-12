import { savePreferences } from '$lib/engine/storage';
import type { ThemePreference } from '$lib/engine/types';

const STORAGE_KEY = 'workouts-theme';

class ThemeStore {
	preference = $state<ThemePreference>('light');
	resolved = $state<'light' | 'dark'>('light');
	private mediaQuery: MediaQueryList | null = null;

	init(savedPreference?: ThemePreference) {
		if (typeof window === 'undefined') return;
		const local = (localStorage.getItem(STORAGE_KEY) as ThemePreference | null) ?? savedPreference ?? 'light';
		this.apply(local, false);

		if (!this.mediaQuery) {
			this.mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
			this.mediaQuery.addEventListener('change', () => {
				if (this.preference === 'system') {
					this.syncDom('system');
				}
			});
		}
	}

	set(next: ThemePreference) {
		this.apply(next, true);
	}

	toggleLightDark() {
		this.set(this.resolved === 'dark' ? 'light' : 'dark');
	}

	private apply(pref: ThemePreference, persist: boolean) {
		this.preference = pref;
		this.syncDom(pref);
		if (persist && typeof window !== 'undefined') {
			try {
				localStorage.setItem(STORAGE_KEY, pref);
			} catch {
				// ignore storage errors
			}
			void savePreferences({ theme: pref });
		}
	}

	private syncDom(pref: ThemePreference) {
		if (typeof window === 'undefined') return;
		const isDark =
			pref === 'dark' ||
			(pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
		this.resolved = isDark ? 'dark' : 'light';
		document.documentElement.dataset.theme = this.resolved;

		const metaTheme = document.querySelector('meta[name="theme-color"]');
		if (metaTheme) {
			metaTheme.setAttribute('content', isDark ? '#000000' : '#ffffff');
		}
		const appleBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
		if (appleBar) {
			appleBar.setAttribute('content', isDark ? 'black-translucent' : 'default');
		}
	}
}

export const themeStore = new ThemeStore();
