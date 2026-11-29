import {
  difficultyLadder,
  type EmbeddedProblem,
  type PublicReference,
  type Recommendation,
} from '@/modules/recommendation/domain/recommendation';

export function rankSemanticCandidates(
  bases: readonly EmbeddedProblem[],
  candidates: readonly EmbeddedProblem[],
  limit: number,
  minCosine: number,
): Recommendation[] {
  const ranked = candidates.flatMap(({ problem, embedding }) => {
    const candidateRank = difficultyLadder.indexOf(problem.difficulty);
    let best: { score: number; basisProblem: PublicReference } | undefined;
    // The reader orders bases by solve time descending and ID ascending.
    for (const basis of bases) {
      const step = candidateRank - difficultyLadder.indexOf(basis.problem.difficulty);
      if (step < 0 || step > 1 || embedding.length !== basis.embedding.length) continue;
      const score = embedding.reduce((sum, value, i) => sum + value * basis.embedding[i]!, 0);
      if (score >= minCosine && (!best || score > best.score)) {
        const { id, slug, title } = basis.problem;
        best = { score, basisProblem: { id, slug, title } };
      }
    }
    return best ? [{ problem, ...best }] : [];
  });

  return ranked
    .sort(
      (left, right) =>
        right.score - left.score ||
        difficultyLadder.indexOf(left.problem.difficulty) -
          difficultyLadder.indexOf(right.problem.difficulty) ||
        compareText(left.problem.slug, right.problem.slug) ||
        compareText(left.problem.id, right.problem.id),
    )
    .slice(0, limit)
    .map(({ problem, basisProblem }) => ({
      problem,
      reason: { type: 'SIMILAR_SEMANTIC', basisProblem },
    }));
}

function compareText(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
