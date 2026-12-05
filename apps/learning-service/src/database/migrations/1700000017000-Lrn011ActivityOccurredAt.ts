import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Lrn011ActivityOccurredAt1700000017000 implements MigrationInterface {
  name = 'Lrn011ActivityOccurredAt1700000017000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE progress_event_receipts ADD COLUMN occurred_at timestamptz',
    );
    await queryRunner.query(
      'UPDATE progress_event_receipts SET occurred_at = received_at WHERE occurred_at IS NULL',
    );
    await queryRunner.query(
      'ALTER TABLE progress_event_receipts ALTER COLUMN occurred_at SET NOT NULL',
    );
    await queryRunner.query(
      'CREATE INDEX progress_receipt_user_occurred_at ON progress_event_receipts(user_id, occurred_at)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX progress_receipt_user_occurred_at');
    await queryRunner.query('ALTER TABLE progress_event_receipts DROP COLUMN occurred_at');
  }
}
