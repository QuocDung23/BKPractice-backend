import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { rankSemanticCandidates } from '@learning/modules/recommendation/domain/rank-semantic-candidates';
import { difficultyLadder } from '@learning/modules/recommendation/domain/recommendation';
import {
  embeddingModelKey,
  readRecommendationMinCosine,
} from '@learning/modules/recommendation/infrastructure/embedding-model';

import { encodeProblems } from './recommendation-encoder';
import { loadRecommendationCatalog } from './recommendation-fixtures';

type RelevanceCase = {
  split: 'calibration' | 'heldOut';
  basisSlug: string;
  relevantSlugs: string[];
  courseSlugs: string[];
};

async function evaluate(split: RelevanceCase['split']): Promise<void> {
  const catalog = loadRecommendationCatalog();
  const cases = (
    JSON.parse(
      readFileSync('tools/recommendation/fixtures/relevance.json', 'utf8'),
    ) as RelevanceCase[]
  ).filter((row) => row.split === split);
  const source = catalog.map(
    ({ id, title, description, inputSpecification, outputSpecification }) => ({
      id,
      title,
      description,
      inputSpecification,
      outputSpecification,
    }),
  );
  const vectors = await encodeProblems(source);
  const byId = new Map(vectors.map(({ id, embedding }) => [id, embedding]));
  const minCosine = readRecommendationMinCosine();

  let baselineHits = 0;
  let hybridHits = 0;
  let baselineRelevant = 0;
  let hybridRelevant = 0;
  let displacedBaselineRelevantAt3 = 0;
  let semanticOutsideTaxonomy = 0;
  for (const fixture of cases) {
    const basis = catalog.find(({ slug }) => slug === fixture.basisSlug);
    if (!basis) throw new Error('Fixture basis missing ' + fixture.basisSlug);
    const basisRank = difficultyLadder.indexOf(basis.difficulty);
    const candidates = catalog.filter(({ id, slug, difficulty }) => {
      const step = difficultyLadder.indexOf(difficulty) - basisRank;
      return id !== basis.id && (step === 0 || step === 1) && !fixture.courseSlugs.includes(slug);
    });
    const baseline = candidates
      .filter(({ topicName }) => topicName === basis.topicName)
      .sort(
        (left, right) =>
          difficultyLadder.indexOf(left.difficulty) - difficultyLadder.indexOf(right.difficulty) ||
          (left.slug < right.slug ? -1 : 1),
      )
      .map(({ slug }) => slug);

    const semantic = rankSemanticCandidates(
      [{ problem: basis, embedding: byId.get(basis.id)! }],
      candidates.map((problem) => ({ problem, embedding: byId.get(problem.id)! })),
      3,
      minCosine,
    ).map(({ problem }) => problem.slug);
    const baselineTop3 = baseline.slice(0, 3);
    const hybrid = [...new Set([...semantic, ...baseline])].slice(0, 3);
    const baselineRelevantSlugs = baselineTop3.filter((slug) =>
      fixture.relevantSlugs.includes(slug),
    );
    const displacedBaselineRelevant = baselineRelevantSlugs.filter(
      (slug) => !hybrid.includes(slug),
    );
    const baselineCount = baselineRelevantSlugs.length;
    const hybridCount = hybrid.filter((slug) => fixture.relevantSlugs.includes(slug)).length;
    const crossTopicHit = semantic.some(
      (slug) => !baseline.includes(slug) && fixture.relevantSlugs.includes(slug),
    );
    baselineHits += Number(baselineCount > 0);
    hybridHits += Number(hybridCount > 0);
    baselineRelevant += baselineCount;
    hybridRelevant += hybridCount;
    displacedBaselineRelevantAt3 += displacedBaselineRelevant.length;
    semanticOutsideTaxonomy += Number(crossTopicHit);
    console.log(
      JSON.stringify({
        basis: basis.slug,
        expected: fixture.relevantSlugs,
        course: fixture.courseSlugs,
        baseline: baselineTop3,
        semantic,
        hybrid,
        crossTopicHit,
        displacedBaselineRelevant,
      }),
    );
  }
  console.log(
    JSON.stringify({
      model: embeddingModelKey,
      minCosine,
      split,
      snapshot: createHash('sha256').update(JSON.stringify(catalog)).digest('hex'),
      catalogSize: catalog.length,
      cases: cases.length,
      truncated: vectors.filter(({ truncated }) => truncated).length,
      baselineHitAt3: baselineHits / cases.length,
      hybridHitAt3: hybridHits / cases.length,
      baselinePrecisionAt3: baselineRelevant / (3 * cases.length),
      hybridPrecisionAt3: hybridRelevant / (3 * cases.length),
      semanticOutsideTaxonomy,
      displacedBaselineRelevantAt3,
    }),
  );
}

const split = process.argv[2];
if (split !== 'calibration' && split !== 'heldOut') {
  console.error('Usage: pnpm recommendation:evaluate <calibration|heldOut>');
  process.exitCode = 1;
} else {
  void evaluate(split).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
