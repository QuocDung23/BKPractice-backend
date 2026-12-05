import type { ProgressTransactionContext } from '@/modules/progress/infrastructure/persistence';
import { ActivityTypeOrmReader } from '@/modules/progress/infrastructure/readers/activity.typeorm-reader';

describe('ActivityTypeOrmReader', () => {
  it('reads only the requested user and maps first completions plus in-window events', async () => {
    const completionAt = new Date('2026-01-01T00:00:00.000Z');
    const eventAt = new Date('2026-01-02T00:00:00.000Z');
    const statements: string[] = [];
    const parameters: unknown[][] = [];
    const responses: unknown[][] = [
      [
        { type: 'PROBLEM', itemId: 'problem-1', completedAt: completionAt },
        { type: 'QUIZ', itemId: 'quiz-1', completedAt: completionAt },
      ],
      [{ occurredAt: eventAt }],
    ];
    const query = jest.fn(async (sql: string, values: unknown[]) => {
      statements.push(sql);
      parameters.push(values);
      return responses.shift() ?? [];
    });
    const manager = { query };
    const context = { getManager: () => manager } as unknown as ProgressTransactionContext;
    const reader = new ActivityTypeOrmReader(context);

    await expect(reader.readActivity('user-1', '2025-12-04', '2026-12-03')).resolves.toEqual({
      firstCompletions: [
        { type: 'PROBLEM', itemId: 'problem-1', completedAt: completionAt },
        { type: 'QUIZ', itemId: 'quiz-1', completedAt: completionAt },
      ],
      events: [{ occurredAt: eventAt }],
    });
    expect(query).toHaveBeenCalledTimes(2);
    expect(statements[0]).toContain('FROM progress');
    expect(statements[0]).toContain('passed = TRUE');
    expect(parameters[0]).toEqual(['user-1']);
    expect(statements[1]).toContain("'Asia/Ho_Chi_Minh'");
    expect(statements[1]).toContain('UNION ALL');
    expect(parameters[1]).toEqual(['user-1', '2025-12-04', '2026-12-03']);
  });
});
