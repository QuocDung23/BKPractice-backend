import { randomUUID } from 'node:crypto';

import { CreateProblemEmbeddings1700000016000 } from '@learning/database/migrations/1700000016000-CreateProblemEmbeddings';
import {
  ALL_LEARNING_MIGRATIONS,
  assertTestDatabase,
  learningDataSourceOptions,
  TEST_DATABASE_URL,
  upsertProblem,
} from '@learning/modules/courses/testing/course-db.helpers';
import { DataSource } from 'typeorm';

import { GetMyRecommendationsUseCase } from '@/modules/recommendation/application/use-cases';
import { embeddingModelKey } from '@/modules/recommendation/infrastructure/embedding-model';
import { embeddingSourceHash } from '@/modules/recommendation/infrastructure/persistence/problem-embedding-source.sql';
import { TypeOrmRecommendationCandidateReader } from '@/modules/recommendation/infrastructure/persistence/recommendation.typeorm-reader';

assertTestDatabase();
const describeIntegration = TEST_DATABASE_URL ? describe : describe.skip;

describeIntegration('Recommendation reader (real PostgreSQL)', () => {
  let source: DataSource;
  const userId = randomUUID();
  const basis = randomUUID();
  const next = randomUUID();
  const semantic = randomUUID();
  const taxonomy = randomUUID();
  const hidden = randomUUID();
  const courseId = randomUUID();
  const chapterId = randomUUID();
  const topicId = randomUUID();
  const problemIds = [basis, next, semantic, taxonomy, hidden];

  beforeAll(async () => {
    source = new DataSource(
      learningDataSourceOptions({
        migrations: [...ALL_LEARNING_MIGRATIONS, CreateProblemEmbeddings1700000016000],
      }),
    );
    await source.initialize();
    await source.runMigrations();
    for (const id of problemIds) await upsertProblem(source, { id });
    await source.query("UPDATE problems SET publish_status = 'ON_HOLD' WHERE id = $1", [hidden]);
    await source.query(
      `INSERT INTO courses (id, title, slug, created_by, status)
       VALUES ($1, 'Test', $2, $3, 'PUBLISHED')`,
      [courseId, courseId, userId],
    );
    await source.query("INSERT INTO chapters (id, course_id, title) VALUES ($1, $2, 'Chapter')", [
      chapterId,
      courseId,
    ]);
    await source.query(
      `INSERT INTO chapter_problems (chapter_id, course_id, problem_id, display_order)
       VALUES ($1,$2,$3,0), ($1,$2,$4,1), ($1,$2,$5,2)`,
      [chapterId, courseId, basis, hidden, next],
    );
    await source.query(
      `INSERT INTO progress (user_id, problem_id, status, best_score, solved_at, last_event_id)
       VALUES ($1,$2,'SOLVED',100,now(),$3)`,
      [userId, basis, randomUUID()],
    );
    await source.query('INSERT INTO topics (id, name) VALUES ($1, $2)', [topicId, topicId]);
    await source.query(
      'INSERT INTO problem_topics (topic_id, problem_id) VALUES ($1,$2), ($1,$3), ($1,$4)',
      [topicId, basis, taxonomy, hidden],
    );
    await source.query(
      `INSERT INTO problem_embeddings (problem_id, model_key, source_hash, embedding)
       SELECT p.id, $1, ${embeddingSourceHash}, $2::real[]
       FROM problems p WHERE p.id = ANY($3::uuid[])`,
      [embeddingModelKey, [1, ...Array<number>(383).fill(0)], [basis, semantic, hidden, next]],
    );
  });

  afterAll(async () => {
    if (!source?.isInitialized) return;
    await source.query('DELETE FROM courses WHERE id = $1', [courseId]);
    await source.query('DELETE FROM progress WHERE user_id = $1', [userId]);
    await source.query('DELETE FROM problems WHERE id = ANY($1::uuid[])', [problemIds]);
    await source.query('DELETE FROM topics WHERE id = $1', [topicId]);
    await source.destroy();
  });

  it('combines all sources, isolates progress and rejects stale or nonpublic embeddings', async () => {
    const useCase = new GetMyRecommendationsUseCase(
      new TypeOrmRecommendationCandidateReader(source),
      0.75,
    );
    const items = await useCase.execute(userId);
    expect(items.map(({ problem, reason }) => [problem.id, reason.type])).toEqual([
      [next, 'NEXT_IN_COURSE'],
      [semantic, 'SIMILAR_SEMANTIC'],
      [taxonomy, 'SIMILAR_TOPIC_TAG'],
    ]);
    expect(items[1]?.reason).toMatchObject({ basisProblem: { id: basis } });
    await expect(useCase.execute(randomUUID())).resolves.toEqual([]);

    await source.query("UPDATE problems SET description = 'Edited' WHERE id = $1", [semantic]);
    expect((await useCase.execute(userId)).map(({ problem }) => problem.id)).toEqual([
      next,
      taxonomy,
    ]);
  });
});
