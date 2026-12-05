import { AcceptedSubmission } from '@/modules/progress/domain';
import type { ProgressTransactionContext } from '@/modules/progress/infrastructure/persistence';
import { ProgressTypeOrmRepository } from '@/modules/progress/infrastructure/persistence/progress.typeorm-repository';

describe('ProgressTypeOrmRepository', () => {
  it('persists the source occurrence timestamp and deduplicates by event id', async () => {
    const query = jest
      .fn()
      .mockResolvedValueOnce([{ event_id: 'event-1' }])
      .mockResolvedValueOnce([]);
    const context = {
      requireManager: () => ({ query }),
    } as unknown as ProgressTransactionContext;
    const repository = new ProgressTypeOrmRepository(context);
    const event = AcceptedSubmission.parse({
      eventId: '11111111-1111-4111-8111-111111111111',
      submissionId: '22222222-2222-4222-8222-222222222222',
      userId: '33333333-3333-4333-8333-333333333333',
      problemId: '44444444-4444-4444-8444-444444444444',
      occurredAt: '2026-01-02T03:04:05.000Z',
      score: 100,
    });

    await expect(repository.recordReceipt(event)).resolves.toBe(true);
    await expect(repository.recordReceipt(event)).resolves.toBe(false);
    expect(query).toHaveBeenNthCalledWith(1, expect.stringContaining('problem_id, occurred_at'), [
      event.eventId,
      event.userId,
      event.problemId,
      event.occurredAt,
    ]);
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('ON CONFLICT (event_id) DO NOTHING'),
      [event.eventId, event.userId, event.problemId, event.occurredAt],
    );
  });
});
