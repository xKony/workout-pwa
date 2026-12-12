export interface DailyReminderOptions {
	time: string; // HH:MM (24h)
	title?: string;
	url?: string;
	now?: Date;
}

function pad2(n: number): string {
	return String(n).padStart(2, '0');
}

function formatLocalDateTime(date: Date, hour: number, minute: number): string {
	const y = date.getFullYear();
	const m = pad2(date.getMonth() + 1);
	const d = pad2(date.getDate());
	return `${y}${m}${d}T${pad2(hour)}${pad2(minute)}00`;
}

function formatUtcStamp(date: Date): string {
	return (
		`${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
		`T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
	);
}

/**
 * Generates an RFC 5545 recurring daily iCalendar (.ics) file so iPhone users
 * get reliable native daily notifications via Apple Calendar with zero backend.
 */
export function buildDailyReminderIcs(options: DailyReminderOptions): string {
	const [rawH, rawM] = options.time.split(':');
	const hour = Math.max(0, Math.min(23, Number.parseInt(rawH || '8', 10) || 8));
	const minute = Math.max(0, Math.min(59, Number.parseInt(rawM || '0', 10) || 0));

	const now = options.now ?? new Date();
	const startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0);
	if (startDate.getTime() <= now.getTime()) {
		startDate.setDate(startDate.getDate() + 1);
	}

	const endDate = new Date(startDate.getTime() + 15 * 60 * 1000);
	const title = options.title ?? 'Daily Workout';
	const url = options.url ?? '';
	const desc = url
		? `Time for your daily workout. Open: ${url}`
		: 'Time for your daily workout.';

	const lines = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//Workouts//Daily Reminder//EN',
		'CALSCALE:GREGORIAN',
		'BEGIN:VEVENT',
		`UID:workouts-daily-${hour}${pad2(minute)}@workouts.app`,
		`DTSTAMP:${formatUtcStamp(now)}`,
		`DTSTART:${formatLocalDateTime(startDate, hour, minute)}`,
		`DTEND:${formatLocalDateTime(endDate, endDate.getHours(), endDate.getMinutes())}`,
		'RRULE:FREQ=DAILY',
		`SUMMARY:${title}`,
		`DESCRIPTION:${desc}`,
		...(url ? [`URL:${url}`] : []),
		'BEGIN:VALARM',
		'TRIGGER:PT0S',
		'ACTION:DISPLAY',
		`DESCRIPTION:${title}`,
		'END:VALARM',
		'END:VEVENT',
		'END:VCALENDAR'
	];

	return lines.join('\r\n');
}

export function downloadDailyReminderIcs(options: DailyReminderOptions): void {
	if (typeof window === 'undefined') return;
	const ics = buildDailyReminderIcs(options);
	const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
	const blobUrl = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = blobUrl;
	link.download = 'daily-workout-reminder.ics';
	document.body.appendChild(link);
	link.click();
	link.remove();
	setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
}
