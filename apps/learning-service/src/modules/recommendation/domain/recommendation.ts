import type { ProblemType } from '@app/contracts';

export const difficultyLadder = ['EASY', 'MEDIUM', 'HARD'] as const;
export type Difficulty = (typeof difficultyLadder)[number];

export type PublicReference = Readonly<{ id: string; slug: string; title: string }>;
export type TaxonomyReference = Readonly<{ id: string; name: string }>;
export type RecommendedProblem = PublicReference & {
  readonly problemType: ProblemType;
  readonly difficulty: Difficulty;
};

export type RecommendationReason =
  | { readonly type: 'NEXT_IN_COURSE'; readonly course: PublicReference }
  | { readonly type: 'SIMILAR_SEMANTIC'; readonly basisProblem: PublicReference }
  | {
      readonly type: 'SIMILAR_TOPIC_TAG';
      readonly topics: readonly TaxonomyReference[];
      readonly tags: readonly TaxonomyReference[];
    };

export type Recommendation = Readonly<{
  problem: RecommendedProblem;
  reason: RecommendationReason;
}>;

export type EmbeddedProblem = Readonly<{
  problem: RecommendedProblem;
  embedding: readonly number[];
}>;

export const maxRecommendations = 10;
export const maxSemanticResults = 3;
export const maxSemanticBases = 5;

export function appendRecommendations(
  selected: Map<string, Recommendation>,
  candidates: readonly Recommendation[],
): void {
  for (const candidate of candidates) {
    if (selected.size === maxRecommendations) break;
    if (!selected.has(candidate.problem.id)) selected.set(candidate.problem.id, candidate);
  }
}
