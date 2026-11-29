import learningDataSource from '@learning/database/data-source';
import {
  embeddingModelKey,
  isCurrentEmbedding,
} from '@learning/modules/recommendation/infrastructure/embedding-model';
import {
  embeddingSourceHash,
  publishedProblem,
} from '@learning/modules/recommendation/infrastructure/persistence/problem-embedding-source.sql';

import { encodeProblems, type EmbeddingSource } from './recommendation-encoder';

type SourceRow = EmbeddingSource & {
  slug: string;
  sourceHash: string;
  storedHash: string | null;
  embedding: unknown;
};

async function buildEmbeddings(checkOnly: boolean): Promise<void> {
  await learningDataSource.initialize();
  try {
    const sources = await learningDataSource.query<SourceRow[]>(
      `SELECT p.id, p.slug, p.title, p.description, p.input_specification AS "inputSpecification",
              p.output_specification AS "outputSpecification", ${embeddingSourceHash} AS "sourceHash",
              e.source_hash AS "storedHash", e.embedding
       FROM problems p
       LEFT JOIN problem_embeddings e ON e.problem_id = p.id AND e.model_key = $1
       WHERE ${publishedProblem}
       ORDER BY p.id`,
      [embeddingModelKey],
    );
    const pending = sources.filter(
      (row) => row.sourceHash !== row.storedHash || !isCurrentEmbedding(row.embedding),
    );
    console.log({
      model: embeddingModelKey,
      publicProblems: sources.length,
      ready: sources.length - pending.length,
      missing: pending.filter(({ storedHash }) => storedHash === null).length,
      staleOrInvalid: pending.filter(({ storedHash }) => storedHash !== null).length,
    });
    if (checkOnly) {
      if (!sources.length || pending.length) process.exitCode = 1;
      return;
    }

    const vectors = await encodeProblems(
      pending.map(({ id, title, description, inputSpecification, outputSpecification }) => ({
        id,
        title,
        description,
        inputSpecification,
        outputSpecification,
      })),
    );
    const hashes = new Map(pending.map(({ id, sourceHash }) => [id, sourceHash]));
    let stored = 0;
    for (const { id, embedding } of vectors) {
      const sourceHash = hashes.get(id);
      const written = await learningDataSource.transaction('READ COMMITTED', async (manager) => {
        const current = await manager.query<{ sourceHash: string }[]>(
          `SELECT ${embeddingSourceHash} AS "sourceHash"
           FROM problems p WHERE p.id = $1 AND ${publishedProblem}
           FOR NO KEY UPDATE`,
          [id],
        );
        if (current[0]?.sourceHash !== sourceHash) return false;
        await manager.query(
          `INSERT INTO problem_embeddings (problem_id, model_key, source_hash, embedding)
           VALUES ($1, $2, $3, $4::real[])
           ON CONFLICT (problem_id, model_key) DO UPDATE SET
             source_hash = EXCLUDED.source_hash, embedding = EXCLUDED.embedding, generated_at = now()`,
          [id, embeddingModelKey, sourceHash, embedding],
        );
        return true;
      });
      if (written) stored++;
    }
    console.log({
      stored,
      skippedChanged: vectors.length - stored,
      truncated: vectors.filter(({ truncated }) => truncated).length,
    });
  } finally {
    await learningDataSource.destroy();
  }
}

const options = process.argv.slice(2);
if (options.some((option) => option !== '--check-only')) {
  console.error('Usage: pnpm recommendation:embeddings [--check-only]');
  process.exitCode = 1;
} else {
  void buildEmbeddings(options.includes('--check-only')).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
