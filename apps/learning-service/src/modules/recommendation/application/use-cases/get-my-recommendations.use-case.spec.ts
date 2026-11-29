import type { RecommendationSnapshot } from '@/modules/recommendation/application/ports/out';
import { GetMyRecommendationsUseCase } from '@/modules/recommendation/application/use-cases';
import type {
  EmbeddedProblem,
  Recommendation,
  RecommendedProblem,
} from '@/modules/recommendation/domain';

function makeProblem(
  id: string,
  difficulty: RecommendedProblem['difficulty'] = 'EASY',
): RecommendedProblem {
  return { id, slug: id, title: id, problemType: 'STANDARD', difficulty };
}

function makeCourseRecommendation(id: string): Recommendation {
  return {
    problem: makeProblem(id),
    reason: { type: 'NEXT_IN_COURSE', course: { id: 'course', slug: 'course', title: 'Course' } },
  };
}

function makeSnapshot() {
  return {
    findNextInCourses: jest.fn<Promise<Recommendation[]>, []>().mockResolvedValue([]),
    findSemanticBases: jest.fn<Promise<EmbeddedProblem[]>, []>().mockResolvedValue([]),
    findSemanticCandidates: jest
      .fn<
        Promise<EmbeddedProblem[]>,
        Parameters<RecommendationSnapshot['findSemanticCandidates']>
      >()
      .mockResolvedValue([]),
    findSimilarByTaxonomy: jest
      .fn<Promise<Recommendation[]>, Parameters<RecommendationSnapshot['findSimilarByTaxonomy']>>()
      .mockResolvedValue([]),
  };
}

describe('GetMyRecommendations', () => {
  it('preserves Course priority, ranks exact cosine, excludes the winners from taxonomy and caps semantic output', async () => {
    const snapshot = makeSnapshot();
    const course = makeCourseRecommendation('course-next');
    snapshot.findNextInCourses.mockResolvedValue([course, course]);
    snapshot.findSemanticBases.mockResolvedValue([
      { problem: makeProblem('recent'), embedding: [1, 0] },
      { problem: makeProblem('older'), embedding: [1, 0] },
      { problem: makeProblem('hard', 'HARD'), embedding: [0, 1] },
    ]);
    snapshot.findSemanticCandidates.mockResolvedValue([
      { problem: makeProblem('a-best'), embedding: [1, 0] },
      { problem: makeProblem('b-next', 'MEDIUM'), embedding: [0.8, 0.6] },
      { problem: makeProblem('c-weak'), embedding: [0.6, 0.8] },
      { problem: makeProblem('d-too-low'), embedding: [0, 1] },
      { problem: makeProblem('e-hard', 'HARD'), embedding: [0, 1] },
    ]);
    const topic: Recommendation = {
      problem: makeProblem('topic'),
      reason: { type: 'SIMILAR_TOPIC_TAG', topics: [{ id: 't', name: 'Tag' }], tags: [] },
    };
    snapshot.findSimilarByTaxonomy.mockResolvedValue([topic]);
    const useCase = new GetMyRecommendationsUseCase(
      {
        read: (userId, operation) => {
          expect(userId).toBe('reader-user');
          return operation(snapshot);
        },
      },
      0.5,
    );
    const items = await useCase.execute('reader-user');
    expect(items.map(({ problem }) => problem.id)).toEqual([
      'course-next',
      'a-best',
      'e-hard',
      'b-next',
      'topic',
    ]);
    expect(items[1]?.reason).toEqual({
      type: 'SIMILAR_SEMANTIC',
      basisProblem: { id: 'recent', slug: 'recent', title: 'recent' },
    });
    expect(snapshot.findSemanticCandidates).toHaveBeenCalledWith(
      ['course-next'],
      ['EASY', 'MEDIUM', 'HARD'],
    );
    expect(snapshot.findSimilarByTaxonomy).toHaveBeenCalledWith(
      ['course-next', 'a-best', 'e-hard', 'b-next'],
      6,
    );
  });

  it('fills with taxonomy when vectors are unavailable and skips lower branches when Course fills the list', async () => {
    const snapshot = makeSnapshot();
    const useCase = new GetMyRecommendationsUseCase(
      {
        read: (_userId, operation) => operation(snapshot),
      },
      0.75,
    );

    await expect(useCase.execute('user')).resolves.toEqual([]);
    expect(snapshot.findSemanticCandidates).not.toHaveBeenCalled();
    expect(snapshot.findSimilarByTaxonomy).toHaveBeenCalledWith([], 10);

    snapshot.findSemanticBases.mockClear();
    snapshot.findSimilarByTaxonomy.mockClear();
    snapshot.findNextInCourses.mockResolvedValue(
      Array.from({ length: 12 }, (_, index) => makeCourseRecommendation(String(index))),
    );
    expect(await useCase.execute('user')).toHaveLength(10);
    expect(snapshot.findSemanticBases).not.toHaveBeenCalled();
    expect(snapshot.findSimilarByTaxonomy).not.toHaveBeenCalled();
  });
});
