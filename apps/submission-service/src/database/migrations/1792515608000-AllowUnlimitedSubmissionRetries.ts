import type { MigrationInterface, QueryRunner } from 'typeorm';

const OPEN_STATUSES = `'PENDING', 'QUEUED', 'RUNNING'`;

/**
 * SUB-002-FR-024/FR-025: a learner may resubmit a problem without limit, including after solving it.
 * The only remaining lock is one submission awaiting a verdict per learner and problem, so the
 * partial unique index reads `status` directly instead of the `official_attempt` column it replaces.
 * The slot is then released by the same UPDATE that writes any verdict, with no flag to clear by
 * hand in three separate code paths.
 */
export class AllowUnlimitedSubmissionRetries1792515608000 implements MigrationInterface {
  name = 'AllowUnlimitedSubmissionRetries1792515608000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('LOCK TABLE "submissions" IN SHARE ROW EXCLUSIVE MODE');
    // The replaced rule only kept `official_attempt` unique, so a learner can already hold several
    // open rows for one problem. Those extras are stale attempts the watchdog would have ended
    // anyway; end all but the newest so the new unique index can be created.
    await queryRunner.query(`
      UPDATE "submissions"
      SET "status" = 'INTERNAL_ERROR', "updated_at" = now()
      WHERE "id" IN (
        SELECT "id"
        FROM (
          SELECT "id",
                 row_number() OVER (
                   PARTITION BY "user_id", "problem_id"
                   ORDER BY "created_at" DESC, "id" DESC
                 ) AS "rank"
          FROM "submissions"
          WHERE "kind" = 'SUBMIT'
            AND "problem_id" IS NOT NULL
            AND "status" IN (${OPEN_STATUSES})
        ) AS ranked
        WHERE "rank" > 1
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_submissions_open_attempt"
      ON "submissions" ("user_id", "problem_id")
      WHERE "kind" = 'SUBMIT' AND "status" IN (${OPEN_STATUSES})
    `);
    // Serves the per-problem status endpoint, which scans every official attempt of one learner.
    await queryRunner.query(`
      CREATE INDEX "IDX_submissions_owner_problem_submit"
      ON "submissions" ("user_id", "problem_id")
      WHERE "kind" = 'SUBMIT'
    `);
    await queryRunner.query('DROP INDEX "UQ_submissions_official_attempt"');
    await queryRunner.query('ALTER TABLE "submissions" DROP COLUMN "official_attempt"');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('LOCK TABLE "submissions" IN SHARE ROW EXCLUSIVE MODE');
    await queryRunner.query(
      'ALTER TABLE "submissions" ADD COLUMN "official_attempt" boolean NOT NULL DEFAULT false',
    );
    // The dropped column cannot be restored exactly; rebuild one representative attempt per learner
    // and problem the same way 1792515607000 did, so the recreated unique index holds.
    await queryRunner.query(`
      UPDATE "submissions" AS submission
      SET "official_attempt" = true
      FROM (
        SELECT DISTINCT ON ("user_id", "problem_id") "id"
        FROM "submissions"
        WHERE "kind" = 'SUBMIT'
          AND "problem_id" IS NOT NULL
          AND "status" IN (${OPEN_STATUSES}, 'ACCEPTED')
        ORDER BY "user_id", "problem_id", ("status" = 'ACCEPTED') DESC, "created_at" DESC, "id"
      ) AS selected
      WHERE submission."id" = selected."id"
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_submissions_official_attempt"
      ON "submissions" ("user_id", "problem_id")
      WHERE "official_attempt" AND "kind" = 'SUBMIT'
    `);
    await queryRunner.query('DROP INDEX "IDX_submissions_owner_problem_submit"');
    await queryRunner.query('DROP INDEX "UQ_submissions_open_attempt"');
  }
}
