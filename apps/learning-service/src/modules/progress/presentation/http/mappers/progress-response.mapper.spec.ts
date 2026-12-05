import { toActivityResponse, toCourseProgressResponse } from './progress-response.mapper';

describe('Progress response mapper', () => {
  it('maps the activity summary without changing local day keys', () => {
    expect(
      toActivityResponse({
        from: '2025-12-04',
        to: '2026-12-03',
        timeZone: 'Asia/Ho_Chi_Minh',
        currentStreakDays: 2,
        days: [{ date: '2026-12-03', activityCount: 1 }],
      }),
    ).toEqual({
      from: '2025-12-04',
      to: '2026-12-03',
      timeZone: 'Asia/Ho_Chi_Minh',
      currentStreakDays: 2,
      days: [{ date: '2026-12-03', activityCount: 1 }],
    });
  });

  it('exposes Learning Item completion and backward-compatible Problem aliases', () => {
    const problemAt = new Date('2026-01-01T00:00:00.000Z');
    const quizAt = new Date('2026-01-02T00:00:00.000Z');

    expect(
      toCourseProgressResponse({
        courseId: 'course',
        completed: 2,
        total: 2,
        chapters: [{ chapterId: 'chapter', completed: 2, total: 2 }],
        completedItems: [
          { type: 'PROBLEM', itemId: 'problem', completedAt: problemAt },
          { type: 'QUIZ', itemId: 'quiz', completedAt: quizAt },
        ],
      }),
    ).toEqual({
      courseId: 'course',
      completed: 2,
      solved: 2,
      total: 2,
      chapters: [{ chapterId: 'chapter', completed: 2, solved: 2, total: 2 }],
      completedItems: [
        { type: 'PROBLEM', itemId: 'problem', completedAt: problemAt.toISOString() },
        { type: 'QUIZ', itemId: 'quiz', completedAt: quizAt.toISOString() },
      ],
      solvedProblems: [{ problemId: 'problem', solvedAt: problemAt.toISOString() }],
    });
  });
});
