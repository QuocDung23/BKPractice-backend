import type { ActivitySnapshot } from '@/modules/progress/domain/activity';
import { ActivityCalculator } from '@/modules/progress/domain/services/activity.calculator';

describe('ActivityCalculator', () => {
  const calculator = new ActivityCalculator();
  const now = new Date('2026-12-03T04:00:00.000Z'); // 11:00 in Ho Chi Minh City.

  it('returns a rolling 365-day calendar including empty days and leap years', () => {
    const result = calculator.calculate(emptySnapshot, now);
    expect(result).toMatchObject({
      from: '2025-12-04',
      to: '2026-12-03',
      timeZone: 'Asia/Ho_Chi_Minh',
      currentStreakDays: 0,
    });
    expect(result.days).toHaveLength(365);
    expect(result.days[0]).toEqual({ date: '2025-12-04', activityCount: 0 });
    expect(result.days.at(-1)).toEqual({ date: '2026-12-03', activityCount: 0 });
    expect(
      calculator
        .calculate(emptySnapshot, new Date('2024-03-01T04:00:00.000Z'))
        .days.some(({ date }) => date === '2024-02-29'),
    ).toBe(true);
  });

  it('buckets events by Ho Chi Minh midnight and counts repeats in the heatmap', () => {
    const snapshot: ActivitySnapshot = {
      firstCompletions: [],
      events: [
        { occurredAt: new Date('2026-12-02T16:59:59.999Z') },
        { occurredAt: new Date('2026-12-02T17:00:00.000Z') },
        { occurredAt: new Date('2026-12-02T17:00:00.000Z') },
      ],
    };
    const result = calculator.calculate(snapshot, now);
    expect(countOn(result.days, '2026-12-02')).toBe(1);
    expect(countOn(result.days, '2026-12-03')).toBe(2);
  });

  it('uses only each Problem and Quiz first completion for a continuous streak', () => {
    const snapshot: ActivitySnapshot = {
      firstCompletions: [
        { type: 'PROBLEM', itemId: 'p1', completedAt: new Date('2026-12-03T02:00:00Z') },
        { type: 'PROBLEM', itemId: 'p1', completedAt: new Date('2026-12-02T02:00:00Z') },
        { type: 'QUIZ', itemId: 'q1', completedAt: new Date('2026-12-02T03:00:00Z') },
        { type: 'QUIZ', itemId: 'q2', completedAt: new Date('2026-12-03T03:00:00Z') },
        { type: 'PROBLEM', itemId: 'p2', completedAt: new Date('2026-12-01T03:00:00Z') },
      ],
      events: [],
    };
    expect(calculator.calculate(snapshot, now).currentStreakDays).toBe(3);
  });

  it('continues from yesterday when today is empty and resets after a missing day', () => {
    const snapshot: ActivitySnapshot = {
      firstCompletions: [
        { type: 'PROBLEM', itemId: 'p1', completedAt: new Date('2026-12-02T04:00:00Z') },
        { type: 'QUIZ', itemId: 'q1', completedAt: new Date('2026-12-01T04:00:00Z') },
      ],
      events: [],
    };
    expect(calculator.calculate(snapshot, now).currentStreakDays).toBe(2);
    expect(
      calculator.calculate({ ...snapshot, firstCompletions: [snapshot.firstCompletions[1]!] }, now)
        .currentStreakDays,
    ).toBe(0);
  });

  it('keeps streak calculation independent from the 365-day heatmap window', () => {
    const today = calculator.getWindow(now).to;
    const snapshot: ActivitySnapshot = {
      firstCompletions: Array.from({ length: 366 }, (_, index) => ({
        type: 'PROBLEM' as const,
        itemId: `p${index}`,
        completedAt: new Date(`${shiftDate(today, -index)}T05:00:00.000Z`),
      })),
      events: [],
    };
    const result = calculator.calculate(snapshot, now);
    expect(result.currentStreakDays).toBe(366);
    expect(result.days).toHaveLength(365);
  });
});

const emptySnapshot: ActivitySnapshot = { firstCompletions: [], events: [] };

function countOn(days: readonly { date: string; activityCount: number }[], date: string): number {
  return days.find((day) => day.date === date)?.activityCount ?? 0;
}

function shiftDate(date: string, offset: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + offset);
  return shifted.toISOString().slice(0, 10);
}
