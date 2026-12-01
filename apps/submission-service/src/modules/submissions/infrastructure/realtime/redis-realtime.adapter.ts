import { REDIS_CHANNELS } from '@app/contracts';
import type { SubmissionRealtimeEnvelope } from '@app/contracts';
import type {
  RealtimePort,
  SubmissionRealtimeNotification,
} from '@submission/modules/submissions/domain/ports/realtime.port';

export interface RedisRealtimeClient {
  readonly status: string;
  on(event: 'error', listener: (error: unknown) => void): unknown;
  connect(): Promise<unknown>;
  publish(channel: string, message: string): Promise<unknown>;
  quit(): Promise<unknown>;
}

export interface WarningLogger {
  warn(message: string): void;
}

/**
 * The judge-result consumer awaits this publish with a prefetch of one, so a command that never
 * settles would stop every other verdict from being applied. Realtime delivery is best-effort
 * (SUB-002-FR-020), so give up quickly instead of waiting on an unreachable Redis.
 */
export const REALTIME_PUBLISH_TIMEOUT_MS = 2_000;

export class RedisRealtimeAdapter implements RealtimePort {
  private unavailableLogged = false;

  constructor(
    private readonly redis: RedisRealtimeClient,
    private readonly logger: WarningLogger,
    private readonly timeoutMs: number = REALTIME_PUBLISH_TIMEOUT_MS,
  ) {
    this.redis.on('error', () => this.logUnavailable());
  }

  async publishResult(
    ownerId: string,
    notification: SubmissionRealtimeNotification,
  ): Promise<void> {
    const envelope = {
      userId: ownerId,
      notification,
    } satisfies SubmissionRealtimeEnvelope;
    try {
      await this.withinTimeout(async () => {
        // A client that connected once and then lost Redis reports a status other than 'wait', so
        // the publish itself is what has to be bounded.
        if (this.redis.status === 'wait') await this.redis.connect();
        await this.redis.publish(REDIS_CHANNELS.submissionResults, JSON.stringify(envelope));
      });
      this.unavailableLogged = false;
    } catch {
      this.logUnavailable();
    }
  }

  private async withinTimeout(work: () => Promise<void>): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const attempt = work();
    // The race leaves the loser pending; keep its later rejection from going unhandled.
    attempt.catch(() => undefined);
    try {
      await Promise.race([
        attempt,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => reject(new Error('Redis publish timed out')), this.timeoutMs);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.redis.status !== 'end') await this.redis.quit();
  }

  private logUnavailable(): void {
    if (this.unavailableLogged) return;
    this.unavailableLogged = true;
    this.logger.warn('Redis realtime publisher unavailable');
  }
}
