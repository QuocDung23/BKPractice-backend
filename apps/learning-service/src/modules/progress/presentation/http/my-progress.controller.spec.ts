import { RequestMethod, ValidationPipe } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';

import { TrustedPrincipalGuard } from '@/modules/problems/presentation/http/guards/trusted-principal.guard';
import type { Principal } from '@/modules/progress/application/models';
import type {
  IGetMyActivityPortIn,
  IGetMyCourseProgressPortIn,
  IGetMySolvedStatusPortIn,
  IListMySolvedProblemsPortIn,
} from '@/modules/progress/application/ports/in';
import { NoProgressQueryDto } from '@/modules/progress/presentation/http/dto';
import { MyProgressController } from '@/modules/progress/presentation/http/my-progress.controller';

const USER_ID = '00000000-0000-4000-8000-000000000001';
const activity = {
  from: '2025-12-04',
  to: '2026-12-03',
  timeZone: 'Asia/Ho_Chi_Minh',
  currentStreakDays: 1,
  days: Array.from({ length: 365 }, (_, index) => ({
    date: new Date(Date.UTC(2025, 11, 4 + index)).toISOString().slice(0, 10),
    activityCount: 0,
  })),
};

describe('My progress activity HTTP endpoint', () => {
  const getActivity: IGetMyActivityPortIn = { execute: jest.fn().mockResolvedValue(activity) };
  const controller = new MyProgressController(
    {} as IListMySolvedProblemsPortIn,
    {} as IGetMySolvedStatusPortIn,
    {} as IGetMyCourseProgressPortIn,
    getActivity,
  );

  beforeEach(() => jest.mocked(getActivity.execute).mockClear());

  it('declares an authenticated GET route and returns the shared response shape', async () => {
    const handler = MyProgressController.prototype.getActivitySummary;
    const principal: Principal = { userId: USER_ID, roles: ['STUDENT'], permissions: [] };

    expect(Reflect.getMetadata('path', handler)).toBe('activity');
    expect(Reflect.getMetadata('method', handler)).toBe(RequestMethod.GET);
    expect(Reflect.getMetadata(GUARDS_METADATA, MyProgressController)).toContain(
      TrustedPrincipalGuard,
    );
    await expect(
      controller.getActivitySummary(principal, new NoProgressQueryDto()),
    ).resolves.toEqual(activity);
    expect(getActivity.execute).toHaveBeenCalledWith(principal);
  });

  it('uses the existing trusted-principal guard to reject missing identity', () => {
    const guard = new TrustedPrincipalGuard();
    const context = (rawHeaders: string[]) =>
      ({
        switchToHttp: () => ({ getRequest: () => ({ rawHeaders }) }),
      }) as unknown as ExecutionContext;

    expect(guard.canActivate(context(['x-auth-user-id', USER_ID]))).toBe(true);
    expect(() => guard.canActivate(context([]))).toThrow();
  });

  it('rejects caller-selected ranges or users through the empty query DTO', async () => {
    const validation = new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const metadata = {
      type: 'query' as const,
      metatype: NoProgressQueryDto,
      data: '',
    };

    await expect(validation.transform({ from: '2026-01-01' }, metadata)).rejects.toThrow();
    await expect(
      validation.transform({ userId: '00000000-0000-4000-8000-000000000002' }, metadata),
    ).rejects.toThrow();
    expect(getActivity.execute).not.toHaveBeenCalled();
  });
});
