import { ApiProperty } from '@nestjs/swagger';

export class ActivityDayResponseDto {
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty({ minimum: 0 }) activityCount!: number;
}

export class ActivityResponseDto {
  @ApiProperty({ format: 'date' }) from!: string;
  @ApiProperty({ format: 'date' }) to!: string;
  @ApiProperty({ example: 'Asia/Ho_Chi_Minh' }) timeZone!: string;
  @ApiProperty({ minimum: 0 }) currentStreakDays!: number;
  @ApiProperty({ type: [ActivityDayResponseDto], minItems: 365, maxItems: 365 })
  days!: ActivityDayResponseDto[];
}
