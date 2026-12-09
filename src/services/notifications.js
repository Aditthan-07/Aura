import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

// Configure notification behavior when app is in foreground
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

/**
 * Request notification permissions from the OS
 * @returns {Promise<boolean>} Whether permissions were granted
 */
export const registerForPushNotificationsAsync = async () => {
  if (Platform.OS === 'web') {
    return false;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Failed to get push token for notification!');
      return false;
    }

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('aura-reminders', {
        name: 'Aura Task Reminders',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#10B981',
      });
    }

    return true;
  } catch (error) {
    console.warn('Error configuring notifications:', error);
    return false;
  }
};

export const REMINDER_LEAD_MS = 30 * 60 * 1000;

/**
 * Parse a date string (YYYY-MM-DD) and time string (e.g. '06:00 PM', '14:00') into a Date object.
 * Rejects malformed dates, calendar rollovers (e.g. Feb 31), and out-of-range times.
 * @param {string} dateStr 
 * @param {string} timeStr 
 * @returns {Date|null}
 */
export const parseTaskDateTime = (dateStr, timeStr) => {
  try {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const dateMatch = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!dateMatch) return null;

    const year = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10);
    const day = parseInt(dateMatch[3], 10);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;

    const cleanTime = (timeStr || '12:00 PM').trim().toUpperCase();
    let hours;
    let minutes;

    // Check AM/PM format (strict anchored match)
    const ampmMatch = cleanTime.match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/);
    if (ampmMatch) {
      let h = parseInt(ampmMatch[1], 10);
      const m = ampmMatch[2] ? parseInt(ampmMatch[2], 10) : 0;
      if (h < 1 || h > 12 || m < 0 || m > 59) return null;
      const isPM = ampmMatch[3] === 'PM';

      if (isPM && h < 12) h += 12;
      if (!isPM && h === 12) h = 0;

      hours = h;
      minutes = m;
    } else {
      // Check 24-hour format (e.g. 14:00)
      const h24Match = cleanTime.match(/^(\d{1,2}):(\d{2})$/);
      if (!h24Match) return null;
      hours = parseInt(h24Match[1], 10);
      minutes = parseInt(h24Match[2], 10);
      if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    }

    const scheduledDate = new Date(year, month - 1, day, hours, minutes, 0);
    if (
      isNaN(scheduledDate.getTime()) ||
      scheduledDate.getFullYear() !== year ||
      scheduledDate.getMonth() !== month - 1 ||
      scheduledDate.getDate() !== day
    ) {
      return null;
    }
    return scheduledDate;
  } catch (e) {
    console.warn('Error parsing datetime:', e);
    return null;
  }
};

/**
 * Compute reminder trigger timestamp 30 minutes prior, or null if invalid/in the past.
 * @param {string} dateStr
 * @param {string} timeStr
 * @param {Date} [now]
 * @returns {Date|null}
 */
export const getReminderTriggerTime = (dateStr, timeStr, now = new Date()) => {
  const scheduledDateTime = parseTaskDateTime(dateStr, timeStr);
  if (!scheduledDateTime) return null;

  const triggerTime = new Date(scheduledDateTime.getTime() - REMINDER_LEAD_MS);
  return triggerTime > now ? triggerTime : null;
};

/**
 * Schedule a local notification 30 minutes before task time
 * @param {Object} task { id, title, date, time }
 * @returns {Promise<string|null>} Scheduled notification ID
 */
export const scheduleTaskReminder = async (task) => {
  if (Platform.OS === 'web') {
    console.log(`[Web] Scheduled local reminder for "${task.title}" at ${task.time}`);
    return 'web_reminder_' + Date.now();
  }

  try {
    const triggerTime = getReminderTriggerTime(task.date, task.time);
    if (!triggerTime) {
      console.log('Reminder time is invalid or in the past; skipping schedule.');
      return null;
    }

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: '🔔 Aura Reminder',
        body: `${task.title} is scheduled in 30 minutes!`,
        sound: true,
        data: { taskId: task.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerTime,
      },
    });

    console.log(`Notification scheduled with ID: ${notificationId} for ${triggerTime.toLocaleTimeString()}`);
    return notificationId;
  } catch (error) {
    console.warn('Failed to schedule local notification:', error);
    return null;
  }
};

/**
 * Cancel a scheduled local notification
 * @param {string} notificationId 
 */
export const cancelTaskReminder = async (notificationId) => {
  if (!notificationId || Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch (e) {
    console.warn('Failed to cancel notification:', e);
  }
};

/**
 * Cancel all scheduled local notifications (used during resets)
 */
export const cancelAllTaskReminders = async () => {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (e) {
    console.warn('Failed to cancel all notifications:', e);
  }
};
