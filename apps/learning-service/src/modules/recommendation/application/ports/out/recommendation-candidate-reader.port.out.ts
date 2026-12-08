import type { Difficulty, EmbeddedProblem, Recommendation } from '@/modules/recommendation/domain';

export const RECOMMENDATION_CANDIDATE_READER = Symbol('RECOMMENDATION_CANDIDATE_READER');

export interface RecommendationSnapshot {
  findNextInCourses(): Promise<Recommendation[]>;
  findSemanticBases(): Promise<EmbeddedProblem[]>;
  findSemanticCandidates(
    excludedIds: readonly string[],
    difficulties: readonly Difficulty[],
  ): Promise<EmbeddedProblem[]>;
  findSimilarByTaxonomy(excludedIds: readonly string[], limit: number): Promise<Recommendation[]>;
}

export interface RecommendationCandidateReader {
  read<T>(userId: string, operation: (snapshot: RecommendationSnapshot) => Promise<T>): Promise<T>;
}
