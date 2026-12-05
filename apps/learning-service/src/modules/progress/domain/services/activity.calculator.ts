import { ACTIVITY_TIME_ZONE, ACTIVITY_WINDOW_DAYS } from '@/modules/progress/domain/activity';
import type {
  ActivityDateWindow,
  ActivitySnapshot,
  ActivitySummary,
} from '@/modules/progress/domain/activity';

const dateFormatter = new Intl.DateTimeFormat('en', {
  timeZone: ACTIVITY_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export class ActivityCalculator {
  getWindow(now: Date): ActivityDateWindow {
    const to = dateKey(now);
    return { from: shiftDate(to, 1 - ACTIVITY_WINDOW_DAYS), to };
  }

  calculate(snapshot: ActivitySnapshot, now: Date): ActivitySummary {
    const { from, to } = this.getWindow(now);
    const counts = new Map<string, number>();
    for (const event of snapshot.events) {
      const date = dateKey(event.occurredAt);
      if (date >= from && date <= to) counts.set(date, (counts.get(date) ?? 0) + 1);
    }

    const firstCompletionByItem = new Map<string, { completedAt: Date; date: string }>();
    for (const completion of snapshot.firstCompletions) {
      const key = `${completion.type}:${completion.itemId}`;
      const previous = firstCompletionByItem.get(key);
      if (!previous || completion.completedAt < previous.completedAt) {
        firstCompletionByItem.set(key, {
          completedAt: completion.completedAt,
          date: dateKey(completion.completedAt),
        });
      }
    }

    const streakDays = new Set([...firstCompletionByItem.values()].map(({ date }) => date));
    let cursor = streakStart(streakDays, to);
    let currentStreakDays = 0;
    while (cursor !== null && streakDays.has(cursor)) {
      currentStreakDays++;
      cursor = shiftDate(cursor, -1);
    }

    const days = Array.from({ length: ACTIVITY_WINDOW_DAYS }, (_, index) => {
      const date = shiftDate(from, index);
      return { date, activityCount: counts.get(date) ?? 0 };
    });
    return { from, to, timeZone: ACTIVITY_TIME_ZONE, currentStreakDays, days };
  }
}

function dateKey(date: Date): string {
  const parts = dateFormatter.formatToParts(date);
  const year = parts.find(({ type }) => type === 'year')?.value;
  const month = parts.find(({ type }) => type === 'month')?.value;
  const day = parts.find(({ type }) => type === 'day')?.value;
  if (!year || !month || !day) throw new Error('Could not format activity date');
  return `${year}-${month}-${day}`;
}

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function streakStart(activeDays: ReadonlySet<string>, today: string): string | null {
  if (activeDays.has(today)) return today;
  const yesterday = shiftDate(today, -1);
  return activeDays.has(yesterday) ? yesterday : null;
}
