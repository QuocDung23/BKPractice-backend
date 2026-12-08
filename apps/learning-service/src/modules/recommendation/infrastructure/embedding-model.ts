export const embeddingModel = {
  id: 'intfloat/multilingual-e5-small',
  revision: 'fd1525a9fd15316a2d503bf26ab031a61d056e98',
  preprocessing: 'public-statement-v1',
  dimensions: 384,
  maxTokens: 512,
} as const;

export const embeddingModelKey = `${embeddingModel.id}@${embeddingModel.revision}:${embeddingModel.preprocessing}`;

// The offline evaluator can calibrate this value on the demo corpus.
export function readRecommendationMinCosine(value = process.env.RECOMMENDATION_MIN_COSINE): number {
  if (value === undefined) return 0.75;
  const score = Number(value);
  if (!value.trim() || !Number.isFinite(score) || score < -1 || score > 1) {
    throw new Error('RECOMMENDATION_MIN_COSINE must be a number from -1 to 1');
  }
  return score;
}

export function isCurrentEmbedding(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length !== embeddingModel.dimensions) return false;
  let squaredNorm = 0;
  for (const element of value as unknown[]) {
    if (typeof element !== 'number' || !Number.isFinite(element)) return false;
    squaredNorm += element * element;
  }
  return Math.abs(squaredNorm - 1) <= 1e-4;
}
