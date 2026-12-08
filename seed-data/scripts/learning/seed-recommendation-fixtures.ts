import { randomUUID } from 'node:crypto';

import learningDataSource from '@learning/database/data-source';

import { loadRecommendationFixtures } from './recommendation-fixtures';

const courseId = 'e5000000-0000-4000-8001-000000000001';
const chapterId = 'e5000000-0000-4000-8001-000000000002';
const courseSlugs = ['recommendation-maze', 'recommendation-course-next'];

async function seedRecommendationFixtures(): Promise<void> {
  const problems = loadRecommendationFixtures();
  for (const slug of courseSlugs) {
    if (!problems.some((problem) => problem.slug === slug)) {
      throw new Error('Missing fixture Course problem ' + slug);
    }
  }
  await learningDataSource.initialize();
  try {
    await learningDataSource.transaction(async (manager) => {
      const [author] = await manager.query<{ id: string }[]>(
        'SELECT created_by AS id FROM courses WHERE deleted_at IS NULL ORDER BY id LIMIT 1',
      );
      if (!author) throw new Error('Seed the Learning catalog before the Recommendation fixtures.');

      await manager.query(
        `INSERT INTO courses (id, slug, title, description, created_by, status)
         VALUES ($1, 'recommendation-demo-course', 'Luyện tập thuật toán',
                 'Học phần dùng để kiểm tra gợi ý bài tập.', $2, 'PUBLISHED')
         ON CONFLICT (id) DO NOTHING`,
        [courseId, author.id],
      );
      await manager.query(
        `INSERT INTO chapters (id, course_id, title, display_order)
         VALUES ($1, $2, 'Bài luyện tập', 0) ON CONFLICT (id) DO NOTHING`,
        [chapterId, courseId],
      );

      for (const problem of problems) {
        const [sample] = problem.testCases;
        if (!sample) throw new Error('Missing test case for ' + problem.slug);
        await manager.query(
          `INSERT INTO problems (
             id, slug, title, description, problem_type, difficulty, input_specification,
             output_specification, examples, publish_status, created_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,'PUBLISHED',$10)
           ON CONFLICT (id) DO NOTHING`,
          [
            problem.id,
            problem.slug,
            problem.title,
            problem.description,
            problem.problemType,
            problem.difficulty,
            problem.inputSpecification,
            problem.outputSpecification,
            JSON.stringify([{ input: sample.input, output: sample.expectedOutput }]),
            author.id,
          ],
        );
        await manager.query('INSERT INTO topics (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [
          problem.topicName,
        ]);
        await manager.query(
          `INSERT INTO problem_topics (problem_id, topic_id)
           SELECT $1, id FROM topics WHERE name = $2 ON CONFLICT DO NOTHING`,
          [problem.id, problem.topicName],
        );
        await manager.query(
          `INSERT INTO problem_languages (problem_id, language, enabled)
           VALUES ($1, 'python', true) ON CONFLICT (problem_id, language) DO NOTHING`,
          [problem.id],
        );
        for (const test of problem.testCases) {
          // The deterministic IDs keep the operation idempotent.
          const testId =
            problem.id.slice(0, 19) +
            '8' +
            String(test.displayOrder + 1).padStart(3, '0') +
            problem.id.slice(23);
          await manager.query(
            `INSERT INTO test_cases (id, problem_id, input, expected_output, is_hidden, score, display_order)
             VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING`,
            [
              testId,
              problem.id,
              test.input,
              test.expectedOutput,
              test.isHidden,
              test.score,
              test.displayOrder,
            ],
          );
        }
      }

      for (const [position, slug] of courseSlugs.entries()) {
        const problem = problems.find((item) => item.slug === slug)!;
        await manager.query(
          `INSERT INTO chapter_problems (id, chapter_id, course_id, problem_id, display_order)
           VALUES ($1,$2,$3,$4,$5) ON CONFLICT (course_id, problem_id) DO NOTHING`,
          [randomUUID(), chapterId, courseId, problem.id, position],
        );
        await manager.query(
          `INSERT INTO course_problem_history (course_id, problem_id)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [courseId, problem.id],
        );
      }
    });
    console.log({ courseId, fixtureProblems: problems.length });
  } finally {
    await learningDataSource.destroy();
  }
}

void seedRecommendationFixtures().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
