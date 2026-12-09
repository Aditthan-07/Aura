import { describe, it, expect, vi } from 'vitest';

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

vi.mock('expo-notifications', () => ({
  setNotificationHandler: vi.fn(),
  SchedulableTriggerInputTypes: { DATE: 'date' },
  AndroidImportance: { MAX: 5 },
  getPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
  setNotificationChannelAsync: vi.fn(async () => {}),
  scheduleNotificationAsync: vi.fn(async () => 'notif_1'),
  cancelScheduledNotificationAsync: vi.fn(async () => {}),
  cancelAllScheduledNotificationsAsync: vi.fn(async () => {}),
}));

import { parseTaskDateTime, getReminderTriggerTime, REMINDER_LEAD_MS } from './notifications';

describe('Aura notifications date/time parsing', () => {
  it('parses valid 12-hour AM/PM and 24-hour times', () => {
    const pm = parseTaskDateTime('2026-12-09', '06:30 PM');
    expect(pm).not.toBeNull();
    expect(pm.getHours()).toBe(18);
    expect(pm.getMinutes()).toBe(30);

    const midnight = parseTaskDateTime('2026-12-09', '12:15 AM');
    expect(midnight.getHours()).toBe(0);
    expect(midnight.getMinutes()).toBe(15);

    const h24 = parseTaskDateTime('2026-12-09', '14:45');
    expect(h24.getHours()).toBe(14);
    expect(h24.getMinutes()).toBe(45);
  });

  it('rejects calendar rollovers, invalid dates, and out-of-range times', () => {
    expect(parseTaskDateTime('2026-02-31', '10:00 AM')).toBeNull();
    expect(parseTaskDateTime('not-a-date', '10:00 AM')).toBeNull();
    expect(parseTaskDateTime('2026-12-09', '25:00')).toBeNull();
    expect(parseTaskDateTime('2026-12-09', '13:00 PM')).toBeNull();
    expect(parseTaskDateTime('2026-12-09', 'abc')).toBeNull();
  });

  it('computes 30-minute advance reminder trigger only when in the future', () => {
    const now = new Date(2026, 11, 9, 17, 0, 0);
    const trigger = getReminderTriggerTime('2026-12-09', '06:00 PM', now);
    expect(trigger).not.toBeNull();
    expect(trigger.getTime()).toBe(new Date(2026, 11, 9, 18, 0, 0).getTime() - REMINDER_LEAD_MS);

    const pastTrigger = getReminderTriggerTime('2026-12-09', '05:15 PM', now);
    expect(pastTrigger).toBeNull();
  });
});
