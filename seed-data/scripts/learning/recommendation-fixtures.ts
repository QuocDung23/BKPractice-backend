import { readFileSync, readdirSync } from 'node:fs';

import type {
  Difficulty,
  RecommendedProblem,
} from '@learning/modules/recommendation/domain/recommendation';

import type { EmbeddingSource } from './recommendation-encoder';

export type CatalogProblem = EmbeddingSource & RecommendedProblem & { topicName: string };

export type DemoProblem = CatalogProblem & {
  testCases: {
    input: string;
    expectedOutput: string;
    isHidden: boolean;
    score: number;
    displayOrder: number;
  }[];
};

export function loadRecommendationFixtures(): DemoProblem[] {
  // These authored fixtures all use stdin/stdout STANDARD problems.
  const rows = JSON.parse(
    readFileSync('seed-data/data/learning/recommendation/problems.json', 'utf8'),
  ) as Omit<DemoProblem, 'problemType'>[];
  return rows.map((row) => ({ ...row, problemType: 'STANDARD' }));
}

export function loadRecommendationCatalog(): CatalogProblem[] {
  const path = 'seed-data/data/learning/problems';
  const seedProblems = readdirSync(path)
    .sort()
    .flatMap((file) => {
      if (!/^course-\d+\.json$/.test(file)) return [];
      const rows = JSON.parse(readFileSync(path + '/' + file, 'utf8')) as (CatalogProblem & {
        publishStatus: string;
        difficulty: Difficulty;
      })[];
      return rows.filter(({ publishStatus }) => publishStatus === 'PUBLISHED');
    });
  return [...seedProblems, ...loadRecommendationFixtures()];
}
