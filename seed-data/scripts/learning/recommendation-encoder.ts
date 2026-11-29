import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

import {
  embeddingModel,
  isCurrentEmbedding,
} from '@learning/modules/recommendation/infrastructure/embedding-model';

export type EmbeddingSource = {
  id: string;
  title: string;
  description: string;
  inputSpecification: string | null;
  outputSpecification: string | null;
};

export type EncodedProblem = {
  id: string;
  embedding: number[];
  truncated: boolean;
};

export async function encodeProblems(
  sources: readonly EmbeddingSource[],
): Promise<EncodedProblem[]> {
  if (sources.length === 0) return [];
  const args = [
    resolve('tools/recommendation/encode-problems.py'),
    '--model',
    embeddingModel.id,
    '--revision',
    embeddingModel.revision,
    '--max-tokens',
    String(embeddingModel.maxTokens),
  ];
  const stdout = await new Promise<string>((resolveOutput, reject) => {
    const child = spawn(process.env.RECOMMENDATION_PYTHON ?? 'python3', args, {
      stdio: ['pipe', 'pipe', 'inherit'],
    });
    const chunks: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.on('error', reject);
    child.stdin.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EPIPE') reject(error);
    });
    child.on('close', (code, signal) => {
      if (code === 0) resolveOutput(Buffer.concat(chunks).toString('utf8'));
      else reject(new Error('Embedding encoder failed (' + String(code ?? signal) + ')'));
    });
    child.stdin.end(sources.map((source) => JSON.stringify(source)).join('\n') + '\n');
  });

  const expected = new Set(sources.map(({ id }) => id));
  const result = stdout
    .trim()
    .split('\n')
    .map((line) => {
      const encoded = JSON.parse(line) as Partial<EncodedProblem>;
      if (
        typeof encoded.id !== 'string' ||
        !expected.delete(encoded.id) ||
        !isCurrentEmbedding(encoded.embedding) ||
        typeof encoded.truncated !== 'boolean'
      ) {
        throw new Error('Embedding encoder returned an unexpected row');
      }
      return { id: encoded.id, embedding: encoded.embedding, truncated: encoded.truncated };
    });
  if (expected.size !== 0) throw new Error('Embedding encoder omitted source rows');
  return result;
}
