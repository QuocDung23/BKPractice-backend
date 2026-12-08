import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProblemEmbeddings1700000016000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE problem_embeddings (
        problem_id uuid NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
        model_key text NOT NULL,
        source_hash text NOT NULL,
        embedding real[] NOT NULL,
        generated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (problem_id, model_key),
        CONSTRAINT "CHK_problem_embeddings_shape" CHECK (
          array_ndims(embedding) = 1 AND cardinality(embedding) = 384
        ),
        CONSTRAINT "CHK_problem_embeddings_source_hash" CHECK (source_hash ~ '^[0-9a-f]{64}$')
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE problem_embeddings');
  }
}
