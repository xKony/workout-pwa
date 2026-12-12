import { describe, expect, it } from 'vitest';
import { buildDailyReminderIcs } from './reminder';

describe('Daily Calendar Reminder (.ics)', () => {
	it('builds a valid daily recurring RFC 5545 calendar invite with alert and deep link', () => {
		const fixedNow = new Date(2026, 0, 10, 7, 30, 0);
		const ics = buildDailyReminderIcs({
			time: '08:15',
			title: 'Daily Workout',
			url: 'https://workouts.example/a6w',
			now: fixedNow
		});

		expect(ics).toContain('BEGIN:VCALENDAR');
		expect(ics).toContain('DTSTART:20260110T081500');
		expect(ics).toContain('DTEND:20260110T083000');
		expect(ics).toContain('RRULE:FREQ=DAILY');
		expect(ics).toContain('URL:https://workouts.example/a6w');
		expect(ics).toContain('BEGIN:VALARM');
		expect(ics).toContain('TRIGGER:PT0S');
		expect(ics).toContain('END:VCALENDAR');
	});

	it('schedules starting tomorrow if the chosen time already passed today', () => {
		const fixedNow = new Date(2026, 0, 10, 19, 0, 0);
		const ics = buildDailyReminderIcs({ time: '08:00', now: fixedNow });
		expect(ics).toContain('DTSTART:20260111T080000');
	});
});
