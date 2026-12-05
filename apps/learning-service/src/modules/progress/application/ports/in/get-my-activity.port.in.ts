import type { Principal } from '@/modules/progress/application/models';
import type { ActivitySummary } from '@/modules/progress/domain/activity';

export interface IGetMyActivityPortIn {
  execute(principal: Principal): Promise<ActivitySummary>;
}

export const GET_MY_ACTIVITY_PORT_IN = Symbol('GET_MY_ACTIVITY_PORT_IN');
