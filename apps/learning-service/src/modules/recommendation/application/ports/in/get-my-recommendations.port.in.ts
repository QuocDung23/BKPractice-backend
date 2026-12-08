import type { Recommendation } from '@/modules/recommendation/domain';

export const GET_MY_RECOMMENDATIONS = Symbol('GET_MY_RECOMMENDATIONS');

export interface IGetMyRecommendationsPortIn {
  execute(userId: string): Promise<readonly Recommendation[]>;
}
