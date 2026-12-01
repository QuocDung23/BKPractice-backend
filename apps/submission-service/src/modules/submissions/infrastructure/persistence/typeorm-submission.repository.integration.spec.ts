import type {
  PersistedSubmissionRecord,
  SubmitVerdictPersistenceInput,
} from '@submission/modules/submissions/domain/ports/submission-repository.port';
import type { HistoryCursor } from '@submission/modules/submissions/domain/submission-history';
import { SubmissionInProgressError } from '@submission/modules/submissions/domain/submission-in-progress.error';
import {
  ACCEPTED_PROGRESS_SCORE,
  SubmissionStatus,
} from '@submission/modules/submissions/domain/submission-record';
import { createSubmitRecord } from '@submission/modules/submissions/domain/submission-record';
import { DataSource } from 'typeorm';

import { SubmissionAcceptedOutbox } from './submission-accepted-outbox.entity';
import { Submission, SubmissionResult } from './submission.entity';
import { TypeormSubmissionRepository } from './typeorm-submission.repository';

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const TEST_DATABASE_NAME = TEST_DATABASE_URL
  ? decodeURIComponent(new URL(TEST_DATABASE_URL).pathname.replace(/^\//, ''))
  : '';

if (TEST_DATABASE_URL && !/_test$/.test(TEST_DATABASE_NAME)) {
  throw new Error('TEST_DATABASE_URL must point to a database whose name ends with _test');
}

const describeIntegration = TEST_DATABASE_URL ? describe : describe.skip;

if (!TEST_DATABASE_URL) {
  console.warn(
    'TEST_DATABASE_URL is not set; skipping TypeormSubmissionRepository integration tests',
  );
}

const OWNER_ID = '00000000-0000-4000-8000-000000000021';
const PROBLEM_ID = '6832170d-de82-41f7-a82c-57b71efbf55c';
const NOW = new Date('2026-01-01T00:00:00.000Z');

function submitRecord(now: Date = NOW) {
  return createSubmitRecord({
    userId: OWNER_ID,
    problemId: PROBLEM_ID,
    language: 'python',
    sourceCode: 'print(1)',
    now,
  });
}

/**
 * A distinct problem per record: SUB-002-FR-024 forbids two attempts awaiting a verdict for the
 * same problem, so a fixture of several open attempts has to spread them across problems.
 */
function problemFor(index: number): string {
  return `6832170d-de82-41f7-a82c-57b71efbf5${index.toString(16).padStart(2, '0')}`;
}

function acceptedInput(submissionId: string, eventId: string): SubmitVerdictPersistenceInput {
  return {
    submissionId,
    verdict: {
      status: SubmissionStatus.Accepted,
      score: ACCEPTED_PROGRESS_SCORE,
      passedTests: 3,
      totalTests: 3,
      runtimeMs: 10,
      memoryKb: 1024,
    },
    acceptedEvent: {
      eventId,
      occurredAt: NOW,
      submissionId,
      userId: OWNER_ID,
      problemId: PROBLEM_ID,
      score: ACCEPTED_PROGRESS_SCORE,
    },
    now: NOW,
  };
}

describeIntegration('TypeormSubmissionRepository', () => {
  let dataSource: DataSource;
  let repository: TypeormSubmissionRepository;

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: TEST_DATABASE_URL,
      entities: [Submission, SubmissionResult, SubmissionAcceptedOutbox],
      migrations: [`${__dirname}/../../../../database/migrations/*{.ts,.js}`],
      synchronize: false,
    });
    await dataSource.initialize();
    await dataSource.runMigrations();
    repository = new TypeormSubmissionRepository(dataSource.getRepository(Submission), dataSource);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await dataSource.query(
      'TRUNCATE "submission_accepted_outbox", "submission_results", "submissions" CASCADE',
    );
  });

  it('applies one verdict when two judge results race for the same submission', async () => {
    const saved = await repository.save(submitRecord());

    const results = await Promise.all([
      repository.applySubmitVerdictOnce(
        acceptedInput(saved.id, '0b7a6e1e-1d7f-4c1a-9e7b-000000000001'),
      ),
      repository.applySubmitVerdictOnce(
        acceptedInput(saved.id, '0b7a6e1e-1d7f-4c1a-9e7b-000000000002'),
      ),
    ]);

    expect(results.filter((row) => row !== null)).toHaveLength(1);
    expect(await dataSource.getRepository(SubmissionResult).count()).toBe(1);
    expect(await dataSource.getRepository(SubmissionAcceptedOutbox).count()).toBe(1);
  });

  // SUB-002-AC-022: the unique index, not the pre-check, decides a race between two connections.
  it('lets one of two concurrent attempts through and releases the slot after a failed dispatch', async () => {
    const attempts = await Promise.allSettled([
      repository.saveOfficialSubmission(submitRecord()),
      repository.saveOfficialSubmission(submitRecord()),
    ]);
    const [winner] = attempts.filter((attempt) => attempt.status === 'fulfilled');
    const [duplicate] = attempts.filter((attempt) => attempt.status === 'rejected');
    expect(winner).toBeDefined();
    expect(duplicate?.reason).toBeInstanceOf(SubmissionInProgressError);
    expect(await repository.getProblemSubmissionState(OWNER_ID, PROBLEM_ID)).toEqual({
      state: 'JUDGING',
      solved: false,
      submissionId: winner!.value.publicId,
    });
    expect(await dataSource.getRepository(Submission).count()).toBe(1);

    await repository.markFailedToDispatch(winner!.value.id, NOW);
    expect(await repository.getProblemSubmissionState(OWNER_ID, PROBLEM_ID)).toEqual({
      state: 'READY',
      solved: false,
      submissionId: null,
    });
    await repository.saveOfficialSubmission(submitRecord());
    expect(await dataSource.getRepository(Submission).count()).toBe(2);
  });

  // SUB-002-AC-021: the verdict write frees the slot even when the verdict is ACCEPTED.
  it('accepts a further attempt after an accepted verdict and keeps reporting the problem solved', async () => {
    const first = await repository.saveOfficialSubmission(submitRecord());
    await repository.applySubmitVerdictOnce(
      acceptedInput(first.id, '0b7a6e1e-1d7f-4c1a-9e7b-000000000011'),
    );

    expect(await repository.getProblemSubmissionState(OWNER_ID, PROBLEM_ID)).toEqual({
      state: 'READY',
      solved: true,
      submissionId: first.publicId,
    });

    const second = await repository.saveOfficialSubmission(submitRecord());
    // The accepted row must not hide the attempt that is still being judged.
    expect(await repository.getProblemSubmissionState(OWNER_ID, PROBLEM_ID)).toEqual({
      state: 'JUDGING',
      solved: true,
      submissionId: second.publicId,
    });
    expect(await dataSource.getRepository(Submission).count()).toBe(2);
    expect(await dataSource.getRepository(SubmissionAcceptedOutbox).count()).toBe(1);
  });

  it('releases the slot when the watchdog expires a stale attempt', async () => {
    const stale = await repository.saveOfficialSubmission(submitRecord());

    const expired = await repository.expireStaleSubmissions(new Date(NOW.getTime() + 1_000), NOW);

    expect(expired.map(({ id }) => id)).toEqual([stale.id]);
    expect(await repository.getProblemSubmissionState(OWNER_ID, PROBLEM_ID)).toMatchObject({
      state: 'READY',
    });
    await expect(repository.saveOfficialSubmission(submitRecord())).resolves.toMatchObject({
      status: SubmissionStatus.Pending,
    });
  });

  it('keeps the slot per problem and per owner', async () => {
    const otherProblem = '6832170d-de82-41f7-a82c-57b71efbf55d';
    const otherOwner = '00000000-0000-4000-8000-000000000022';

    await repository.saveOfficialSubmission(submitRecord());
    await expect(
      repository.saveOfficialSubmission({ ...submitRecord(), problemId: otherProblem }),
    ).resolves.toBeDefined();
    await expect(
      repository.saveOfficialSubmission({ ...submitRecord(), userId: otherOwner }),
    ).resolves.toBeDefined();

    expect(await dataSource.getRepository(Submission).count()).toBe(3);
  });

  it('pages through records that share one created_at without repeating or skipping any', async () => {
    const saved: PersistedSubmissionRecord[] = [];
    for (let index = 0; index < 5; index += 1) {
      saved.push(await repository.save({ ...submitRecord(), problemId: problemFor(index) }));
    }

    const seen: string[] = [];
    let cursor: HistoryCursor | null = null;
    for (;;) {
      const slice = await repository.listByOwner(OWNER_ID, {}, cursor, 3);
      const page = slice.items.slice(0, 2);
      seen.push(...page.map((item) => item.publicId));
      const last = page.at(-1);
      if (slice.items.length <= 2 || !last) break;
      cursor = { createdAt: last.cursorCreatedAt, publicId: last.publicId };
    }

    expect(seen).toHaveLength(saved.length);
    expect(new Set(seen)).toEqual(new Set(saved.map((record) => record.publicId)));
  });

  it('keeps earlier pages stable when a newer record is saved between two page reads', async () => {
    const saved: PersistedSubmissionRecord[] = [];
    for (let index = 0; index < 5; index += 1) {
      saved.push(await repository.save({ ...submitRecord(), problemId: problemFor(index) }));
    }

    const firstSlice = await repository.listByOwner(OWNER_ID, {}, null, 3);
    const firstPage = firstSlice.items.slice(0, 2);
    const last = firstPage.at(-1);
    if (!last) throw new Error('first page is empty');

    await repository.save({
      ...submitRecord(new Date('2026-01-02T00:00:00.000Z')),
      problemId: problemFor(9),
    });

    const secondSlice = await repository.listByOwner(
      OWNER_ID,
      {},
      { createdAt: last.cursorCreatedAt, publicId: last.publicId },
      3,
    );

    const combined = [...firstPage, ...secondSlice.items].map((item) => item.publicId);
    expect(new Set(combined).size).toBe(combined.length);
    expect(combined.sort()).toEqual(saved.map((record) => record.publicId).sort());
  });
});
