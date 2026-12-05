export const ACTIVITY_TIME_ZONE = 'Asia/Ho_Chi_Minh';
export const ACTIVITY_WINDOW_DAYS = 365;

export type ActivityItemType = 'PROBLEM' | 'QUIZ';

export interface ActivityCompletionProjection {
  readonly type: ActivityItemType;
  readonly itemId: string;
  readonly completedAt: Date;
}

export interface ActivityEventProjection {
  readonly occurredAt: Date;
}

export interface ActivitySnapshot {
  readonly firstCompletions: readonly ActivityCompletionProjection[];
  readonly events: readonly ActivityEventProjection[];
}

export interface ActivityDateWindow {
  readonly from: string;
  readonly to: string;
}

export interface ActivityDay {
  readonly date: string;
  readonly activityCount: number;
}

export interface ActivitySummary extends ActivityDateWindow {
  readonly timeZone: typeof ACTIVITY_TIME_ZONE;
  readonly currentStreakDays: number;
  readonly days: readonly ActivityDay[];
}
