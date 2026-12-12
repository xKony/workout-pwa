export type WakeLockStatus = 'unsupported' | 'inactive' | 'active';

interface WakeLockSentinelLike {
	released: boolean;
	release: () => Promise<void>;
	addEventListener?: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
	wakeLock?: {
		request: (type: 'screen') => Promise<WakeLockSentinelLike>;
	};
}

/**
 * Manages Screen Wake Lock (`navigator.wakeLock`) with automatic re-acquisition
 * when the browser tab becomes visible again during an active workout.
 */
export class WakeLockManager {
	private sentinel: WakeLockSentinelLike | null = null;
	private shouldHold = false;
	private onStatusChange?: (status: WakeLockStatus) => void;
	private visibilityBound = false;

	constructor(onStatusChange?: (status: WakeLockStatus) => void) {
		this.onStatusChange = onStatusChange;
	}

	public isSupported(): boolean {
		return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
	}

	public async acquire(): Promise<boolean> {
		this.shouldHold = true;
		this.bindVisibilityListener();

		if (!this.isSupported()) {
			this.onStatusChange?.('unsupported');
			return false;
		}

		try {
			const nav = navigator as unknown as NavigatorWithWakeLock;
			this.sentinel = (await nav.wakeLock?.request('screen')) ?? null;
			this.sentinel?.addEventListener?.('release', () => {
				if (!this.shouldHold) {
					this.onStatusChange?.('inactive');
				}
			});
			this.onStatusChange?.('active');
			return true;
		} catch {
			this.onStatusChange?.('inactive');
			return false;
		}
	}

	public async release(): Promise<void> {
		this.shouldHold = false;
		if (this.sentinel) {
			try {
				await this.sentinel.release();
			} catch {
				// ignore release error
			}
			this.sentinel = null;
		}
		this.onStatusChange?.(this.isSupported() ? 'inactive' : 'unsupported');
	}

	public destroy(): void {
		void this.release();
		if (typeof document !== 'undefined' && this.visibilityBound) {
			document.removeEventListener('visibilitychange', this.handleVisibilityChange);
			this.visibilityBound = false;
		}
	}

	private bindVisibilityListener(): void {
		if (typeof document === 'undefined' || this.visibilityBound) return;
		document.addEventListener('visibilitychange', this.handleVisibilityChange);
		this.visibilityBound = true;
	}

	private handleVisibilityChange = (): void => {
		if (document.visibilityState === 'visible' && this.shouldHold) {
			void this.acquire();
		}
	};
}
