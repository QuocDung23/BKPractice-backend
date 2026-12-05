import { Injectable } from '@nestjs/common';

import type { ActivityReader } from '@/modules/progress/application/ports/out';
import {
  ACTIVITY_TIME_ZONE,
  type ActivityCompletionProjection,
  type ActivityEventProjection,
  type ActivitySnapshot,
  type ActivityItemType,
} from '@/modules/progress/domain/activity';
import { ProgressTransactionContext } from '@/modules/progress/infrastructure/persistence';

interface ActivityCompletionRow {
  readonly type: ActivityItemType;
  readonly itemId: string;
  readonly completedAt: Date | string;
}

interface ActivityEventRow {
  readonly occurredAt: Date | string;
}

@Injectable()
export class ActivityTypeOrmReader implements ActivityReader {
  constructor(private readonly context: ProgressTransactionContext) {}

  async readActivity(userId: string, from: string, to: string): Promise<ActivitySnapshot> {
    const manager = this.context.getManager();
    const [completions, events] = await Promise.all([
      manager.query<ActivityCompletionRow[]>(
        `SELECT 'PROBLEM' AS type, problem_id AS "itemId", solved_at AS "completedAt"
         FROM progress
         WHERE user_id = $1::uuid AND status = 'SOLVED' AND solved_at IS NOT NULL
         UNION ALL
         SELECT 'QUIZ' AS type, quiz_id AS "itemId", MIN(finished_at) AS "completedAt"
         FROM quiz_attempts
         WHERE user_id = $1::uuid AND status = 'FINISHED' AND passed = TRUE
         GROUP BY quiz_id`,
        [userId],
      ),
      manager.query<ActivityEventRow[]>(
        `SELECT occurred_at AS "occurredAt"
         FROM progress_event_receipts
         WHERE user_id = $1::uuid
           AND occurred_at >= (($2::date::timestamp) AT TIME ZONE '${ACTIVITY_TIME_ZONE}')
           AND occurred_at < ((($3::date + 1)::timestamp) AT TIME ZONE '${ACTIVITY_TIME_ZONE}')
         UNION ALL
         SELECT finished_at AS "occurredAt"
         FROM quiz_attempts
         WHERE user_id = $1::uuid AND status = 'FINISHED' AND passed = TRUE
           AND finished_at >= (($2::date::timestamp) AT TIME ZONE '${ACTIVITY_TIME_ZONE}')
           AND finished_at < ((($3::date + 1)::timestamp) AT TIME ZONE '${ACTIVITY_TIME_ZONE}')`,
        [userId, from, to],
      ),
    ]);

    return {
      firstCompletions: completions.map(toCompletionProjection),
      events: events.map(toEventProjection),
    };
  }
}

function toCompletionProjection(row: ActivityCompletionRow): ActivityCompletionProjection {
  return { type: row.type, itemId: row.itemId, completedAt: new Date(row.completedAt) };
}

function toEventProjection(row: ActivityEventRow): ActivityEventProjection {
  return { occurredAt: new Date(row.occurredAt) };
}
