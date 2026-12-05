import type { ActivitySnapshot } from '@/modules/progress/domain/activity';

export interface ActivityReader {
  readActivity(userId: string, from: string, to: string): Promise<ActivitySnapshot>;
}
