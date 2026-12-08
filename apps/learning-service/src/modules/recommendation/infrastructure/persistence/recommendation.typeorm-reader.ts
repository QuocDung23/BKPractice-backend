import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import type {
  RecommendationCandidateReader,
  RecommendationSnapshot,
} from '@/modules/recommendation/application/ports/out';
import {
  difficultyLadder,
  maxSemanticBases,
  type Difficulty,
  type EmbeddedProblem,
  type PublicReference,
  type Recommendation,
  type RecommendedProblem,
  type TaxonomyReference,
} from '@/modules/recommendation/domain';
import {
  embeddingModelKey,
  isCurrentEmbedding,
} from '@/modules/recommendation/infrastructure/embedding-model';
import {
  embeddingSourceHash,
  publishedProblem,
} from '@/modules/recommendation/infrastructure/persistence/problem-embedding-source.sql';

const problemSummary = `
  jsonb_build_object('id', p.id, 'slug', p.slug, 'title', p.title,
    'problemType', p.problem_type, 'difficulty', p.difficulty)
`;

const solvedProblems = `
  SELECT pr.problem_id, pr.solved_at, p.difficulty
  FROM progress pr
  JOIN problems p ON p.id = pr.problem_id
  WHERE pr.user_id = $1 AND pr.status = 'SOLVED' AND pr.solved_at IS NOT NULL
    AND ${publishedProblem}
`;

type VectorRow = { problem: RecommendedProblem; embedding: unknown };

@Injectable()
export class TypeOrmRecommendationCandidateReader implements RecommendationCandidateReader {
  constructor(private readonly dataSource: DataSource) {}

  async read<T>(
    userId: string,
    operation: (snapshot: RecommendationSnapshot) => Promise<T>,
  ): Promise<T> {
    return this.dataSource.transaction('REPEATABLE READ', async (manager) => {
      await manager.query('SET TRANSACTION READ ONLY');
      return operation({
        findNextInCourses: () => this.findNextInCourses(manager, userId),
        findSemanticBases: () => this.findSemanticBases(manager, userId),
        findSemanticCandidates: (excludedIds, difficulties) =>
          this.findSemanticCandidates(manager, userId, excludedIds, difficulties),
        findSimilarByTaxonomy: (excludedIds, limit) =>
          this.findSimilarByTaxonomy(manager, userId, excludedIds, limit),
      });
    });
  }

  private async findNextInCourses(
    manager: EntityManager,
    userId: string,
  ): Promise<Recommendation[]> {
    const rows = await manager.query<{ problem: RecommendedProblem; course: PublicReference }[]>(
      `WITH solved AS (${solvedProblems}),
       followed AS (
         SELECT cp.course_id, MAX(s.solved_at) AS last_solved_at
         FROM solved s
         JOIN chapter_problems cp ON cp.problem_id = s.problem_id
         JOIN courses c ON c.id = cp.course_id
         WHERE c.status = 'PUBLISHED' AND c.deleted_at IS NULL
         GROUP BY cp.course_id
       ),
       next_by_course AS (
         SELECT DISTINCT ON (f.course_id) f.course_id, cp.problem_id
         FROM followed f
         JOIN chapter_problems cp ON cp.course_id = f.course_id
         JOIN chapters ch ON ch.id = cp.chapter_id
         JOIN problems p ON p.id = cp.problem_id
         WHERE ${publishedProblem}
           AND NOT EXISTS (SELECT 1 FROM solved s WHERE s.problem_id = p.id)
         ORDER BY f.course_id, ch.display_order, ch.id, cp.display_order, cp.id
       )
       SELECT ${problemSummary} AS problem,
              jsonb_build_object('id', c.id, 'slug', c.slug, 'title', c.title) AS course
       FROM next_by_course n
       JOIN followed f ON f.course_id = n.course_id
       JOIN courses c ON c.id = n.course_id
       JOIN problems p ON p.id = n.problem_id
       ORDER BY f.last_solved_at DESC, n.course_id`,
      [userId],
    );
    return rows.map(({ problem, course }) => ({
      problem,
      reason: { type: 'NEXT_IN_COURSE', course },
    }));
  }

  private async findSemanticBases(
    manager: EntityManager,
    userId: string,
  ): Promise<EmbeddedProblem[]> {
    // Keep rule-based recommendations available while the embedding migration is pending.
    const [schema] = await manager.query<{ available: boolean }[]>(
      "SELECT to_regclass('problem_embeddings') IS NOT NULL AS available",
    );
    if (!schema?.available) return [];

    const rows = await manager.query<VectorRow[]>(
      `WITH solved AS (${solvedProblems})
       SELECT ${problemSummary} AS problem, e.embedding
       FROM solved s
       JOIN problems p ON p.id = s.problem_id
       JOIN problem_embeddings e ON e.problem_id = p.id AND e.model_key = $2
       WHERE e.source_hash = ${embeddingSourceHash}
       ORDER BY s.solved_at DESC, s.problem_id`,
      [userId, embeddingModelKey],
    );
    return readVectors(rows, maxSemanticBases);
  }

  private async findSemanticCandidates(
    manager: EntityManager,
    userId: string,
    excludedIds: readonly string[],
    difficulties: readonly Difficulty[],
  ): Promise<EmbeddedProblem[]> {
    const rows = await manager.query<VectorRow[]>(
      `WITH solved AS (${solvedProblems})
       SELECT ${problemSummary} AS problem, e.embedding
       FROM problem_embeddings e
       JOIN problems p ON p.id = e.problem_id
       WHERE e.model_key = $2 AND ${publishedProblem}
         AND p.id <> ALL($3::uuid[]) AND p.difficulty::text = ANY($4::text[])
         AND e.source_hash = ${embeddingSourceHash}
         AND NOT EXISTS (SELECT 1 FROM solved s WHERE s.problem_id = p.id)`,
      [userId, embeddingModelKey, excludedIds, difficulties],
    );
    return readVectors(rows);
  }

  private async findSimilarByTaxonomy(
    manager: EntityManager,
    userId: string,
    excludedIds: readonly string[],
    limit: number,
  ): Promise<Recommendation[]> {
    const rows = await manager.query<
      {
        problem: RecommendedProblem;
        topics: TaxonomyReference[];
        tags: TaxonomyReference[];
      }[]
    >(
      `WITH solved AS (${solvedProblems}),
       basis_refs AS (
         SELECT 'topic' AS kind, pt.topic_id AS ref_id, s.difficulty
         FROM solved s JOIN problem_topics pt ON pt.problem_id = s.problem_id
         UNION
         SELECT 'tag', pt.tag_id, s.difficulty
         FROM solved s JOIN problem_tags pt ON pt.problem_id = s.problem_id
       ),
       matched AS (
         SELECT pt.problem_id, r.kind, r.ref_id, t.name, r.difficulty
         FROM basis_refs r
         JOIN problem_topics pt ON r.kind = 'topic' AND pt.topic_id = r.ref_id
         JOIN topics t ON t.id = r.ref_id
         UNION ALL
         SELECT pt.problem_id, r.kind, r.ref_id, t.name, r.difficulty
         FROM basis_refs r
         JOIN problem_tags pt ON r.kind = 'tag' AND pt.tag_id = r.ref_id
         JOIN tags t ON t.id = r.ref_id
       ),
       distinct_refs AS (
         SELECT DISTINCT p.id, m.kind, m.ref_id, m.name
         FROM matched m JOIN problems p ON p.id = m.problem_id
         WHERE ${publishedProblem}
           AND p.id <> ALL($2::uuid[])
           AND NOT EXISTS (SELECT 1 FROM solved s WHERE s.problem_id = p.id)
           AND array_position($3::text[], p.difficulty::text) -
               array_position($3::text[], m.difficulty::text) IN (0, 1)
       ),
       ranked AS (
         SELECT id, count(*) AS score,
           COALESCE(jsonb_agg(jsonb_build_object('id', ref_id, 'name', name) ORDER BY ref_id)
             FILTER (WHERE kind = 'topic'), '[]'::jsonb) AS topics,
           COALESCE(jsonb_agg(jsonb_build_object('id', ref_id, 'name', name) ORDER BY ref_id)
             FILTER (WHERE kind = 'tag'), '[]'::jsonb) AS tags
         FROM distinct_refs GROUP BY id
       )
       SELECT ${problemSummary} AS problem, r.topics, r.tags
       FROM ranked r JOIN problems p ON p.id = r.id
       ORDER BY r.score DESC, array_position($3::text[], p.difficulty::text), p.slug, p.id
       LIMIT $4`,
      [userId, excludedIds, difficultyLadder, limit],
    );
    return rows.map(({ problem, topics, tags }) => ({
      problem,
      reason: { type: 'SIMILAR_TOPIC_TAG', topics, tags },
    }));
  }
}

function readVectors(rows: readonly VectorRow[], limit = rows.length): EmbeddedProblem[] {
  const result: EmbeddedProblem[] = [];
  for (const { problem, embedding } of rows) {
    if (isCurrentEmbedding(embedding)) result.push({ problem, embedding });
    if (result.length === limit) break;
  }
  return result;
}
