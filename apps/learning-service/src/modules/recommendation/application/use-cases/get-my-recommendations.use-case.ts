import type { IGetMyRecommendationsPortIn } from '@/modules/recommendation/application/ports/in';
import type { RecommendationCandidateReader } from '@/modules/recommendation/application/ports/out';
import {
  appendRecommendations,
  difficultyLadder,
  maxRecommendations,
  maxSemanticResults,
  rankSemanticCandidates,
  type Recommendation,
} from '@/modules/recommendation/domain';

export class GetMyRecommendationsUseCase implements IGetMyRecommendationsPortIn {
  constructor(
    private readonly reader: RecommendationCandidateReader,
    private readonly minCosine: number,
  ) {}

  async execute(userId: string): Promise<readonly Recommendation[]> {
    return this.reader.read(userId, async (snapshot) => {
      const selected = new Map<string, Recommendation>();
      appendRecommendations(selected, await snapshot.findNextInCourses());
      if (selected.size === maxRecommendations) return [...selected.values()];

      const bases = await snapshot.findSemanticBases();
      if (bases.length > 0) {
        const difficulties = difficultyLadder.filter((_, candidateRank) =>
          bases.some(({ problem }) => {
            const step = candidateRank - difficultyLadder.indexOf(problem.difficulty);
            return step === 0 || step === 1;
          }),
        );
        const candidates = await snapshot.findSemanticCandidates(
          [...selected.keys()],
          difficulties,
        );
        const limit = Math.min(maxSemanticResults, maxRecommendations - selected.size);
        appendRecommendations(
          selected,
          rankSemanticCandidates(bases, candidates, limit, this.minCosine),
        );
      }

      const remaining = maxRecommendations - selected.size;
      if (remaining > 0) {
        appendRecommendations(
          selected,
          await snapshot.findSimilarByTaxonomy([...selected.keys()], remaining),
        );
      }
      return [...selected.values()];
    });
  }
}
