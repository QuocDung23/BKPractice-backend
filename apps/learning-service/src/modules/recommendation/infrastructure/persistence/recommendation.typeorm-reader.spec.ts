import { DataSource } from 'typeorm';

import { GetMyRecommendationsUseCase } from '@/modules/recommendation/application/use-cases';
import { TypeOrmRecommendationCandidateReader } from '@/modules/recommendation/infrastructure/persistence/recommendation.typeorm-reader';

describe('Recommendation reader during rollout', () => {
  it('returns Course and Topic recommendations before the embedding table exists', async () => {
    const source = new DataSource({ type: 'postgres' });
    const base = { title: 'Problem', problemType: 'STANDARD', difficulty: 'EASY' };
    const query = jest
      .spyOn(source.manager, 'query')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          problem: { ...base, id: 'next', slug: 'next' },
          course: { id: 'course', slug: 'course', title: 'Course' },
        },
      ])
      .mockResolvedValueOnce([{ available: false }])
      .mockResolvedValueOnce([
        {
          problem: { ...base, id: 'similar', slug: 'similar' },
          topics: [{ id: 'topic', name: 'Topic' }],
          tags: [],
        },
      ]);
    jest.spyOn(source, 'transaction').mockImplementation(async (_isolation, operation) => {
      return operation(source.manager);
    });
    const useCase = new GetMyRecommendationsUseCase(
      new TypeOrmRecommendationCandidateReader(source),
      0.75,
    );

    const items = await useCase.execute('student');

    expect(items.map(({ problem, reason }) => [problem.id, reason.type])).toEqual([
      ['next', 'NEXT_IN_COURSE'],
      ['similar', 'SIMILAR_TOPIC_TAG'],
    ]);
    expect(query).toHaveBeenCalledTimes(4);
    expect(query).toHaveBeenNthCalledWith(3, expect.stringContaining('to_regclass'));
    expect(query).toHaveBeenNthCalledWith(4, expect.stringContaining('basis_refs'), [
      'student',
      ['next'],
      ['EASY', 'MEDIUM', 'HARD'],
      9,
    ]);
  });
});
