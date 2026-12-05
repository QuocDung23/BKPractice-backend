import type { ActivityReader } from '@/modules/progress/application/ports/out';
import { GetMyActivityUseCase } from '@/modules/progress/application/use-cases/get-my-activity.use-case';
import { ActivityCalculator } from '@/modules/progress/domain/services';

describe('GetMyActivityUseCase', () => {
  afterEach(() => jest.useRealTimers());

  it('uses the trusted principal and one captured time to read the full activity summary', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-03T04:00:00.000Z'));
    const reader: ActivityReader = { readActivity: jest.fn().mockResolvedValue(emptySnapshot) };
    const useCase = new GetMyActivityUseCase(reader, new ActivityCalculator());

    const result = await useCase.execute({ userId: 'current-user', roles: [], permissions: [] });

    expect(reader.readActivity).toHaveBeenCalledWith('current-user', '2025-12-04', '2026-12-03');
    expect(result.days).toHaveLength(365);
    expect(result.timeZone).toBe('Asia/Ho_Chi_Minh');
  });

  it('does not return a partial result when the reader fails', async () => {
    const reader: ActivityReader = {
      readActivity: jest.fn().mockRejectedValue(new Error('read failed')),
    };
    const useCase = new GetMyActivityUseCase(reader, new ActivityCalculator());

    await expect(
      useCase.execute({ userId: 'current-user', roles: [], permissions: [] }),
    ).rejects.toThrow('read failed');
  });
});

const emptySnapshot = { firstCompletions: [], events: [] } as const;
