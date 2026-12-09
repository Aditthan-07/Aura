import { describe, it, expect, beforeEach, vi } from 'vitest';

const store = new Map();

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (key) => (store.has(key) ? store.get(key) : null)),
    setItem: vi.fn(async (key, val) => {
      store.set(key, val);
    }),
    removeItem: vi.fn(async (key) => {
      store.delete(key);
    }),
  },
}));

import {
  formatLocalDateISO,
  addTask,
  getTasks,
  sortTasksByPriority,
  toggleTaskStatus,
  deleteTask,
  getStats,
} from './storage';

describe('Aura storage service', () => {
  beforeEach(() => {
    store.clear();
  });

  it('formats local calendar dates without UTC rollover', () => {
    const dt = new Date(2026, 11, 9, 0, 15, 0); // Dec 9, 2026 00:15 local
    expect(formatLocalDateISO(dt)).toBe('2026-12-09');
  });

  it('rejects blank task titles and normalizes invalid priorities', async () => {
    await expect(addTask({ title: '   ' })).rejects.toThrow('Task title cannot be empty');

    const created = await addTask({ title: '  Read paper  ', priority: 'urgent' });
    expect(created.title).toBe('Read paper');
    expect(created.priority).toBe('medium');
    expect(created.status).toBe('pending');
  });

  it('sorts tasks by priority high > medium > low', () => {
    const sorted = sortTasksByPriority([
      { id: '1', priority: 'low' },
      { id: '2', priority: 'high' },
      { id: '3', priority: 'medium' },
    ]);
    expect(sorted.map((t) => t.id)).toEqual(['2', '3', '1']);
  });

  it('clears stale notificationId when reopening a completed task and updates stats', async () => {
    const task = await addTask({
      title: 'Evening Walk',
      date: '2026-12-09',
      priority: 'high',
      notificationId: 'notif_123',
    });

    await toggleTaskStatus(task.id);
    let tasks = await getTasks();
    expect(tasks[0].status).toBe('completed');
    expect(tasks[0].completedAt).toBeTruthy();

    await toggleTaskStatus(task.id);
    tasks = await getTasks();
    expect(tasks[0].status).toBe('pending');
    expect(tasks[0].notificationId).toBeNull();
    expect(tasks[0].completedAt).toBeNull();

    await deleteTask(task.id);
    const stats = await getStats();
    expect(stats.total).toBe(0);
    expect(stats.completionRate).toBe(0);
  });
});
