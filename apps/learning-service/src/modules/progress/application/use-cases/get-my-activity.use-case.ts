import { Inject, Injectable } from '@nestjs/common';

import type { Principal } from '@/modules/progress/application/models';
import type { IGetMyActivityPortIn } from '@/modules/progress/application/ports/in';
import type { ActivityReader } from '@/modules/progress/application/ports/out';
import { ActivityCalculator } from '@/modules/progress/domain/services';
import { ACTIVITY_READER } from '@/modules/progress/progress.tokens';

@Injectable()
export class GetMyActivityUseCase implements IGetMyActivityPortIn {
  constructor(
    @Inject(ACTIVITY_READER) private readonly reader: ActivityReader,
    private readonly calculator: ActivityCalculator,
  ) {}

  async execute(principal: Principal) {
    const now = new Date();
    const { from, to } = this.calculator.getWindow(now);
    const snapshot = await this.reader.readActivity(principal.userId, from, to);
    return this.calculator.calculate(snapshot, now);
  }
}
