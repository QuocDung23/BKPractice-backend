import { Module } from '@nestjs/common';

import { GET_MY_RECOMMENDATIONS } from '@/modules/recommendation/application/ports/in';
import {
  RECOMMENDATION_CANDIDATE_READER,
  type RecommendationCandidateReader,
} from '@/modules/recommendation/application/ports/out';
import { GetMyRecommendationsUseCase } from '@/modules/recommendation/application/use-cases';
import {
  readRecommendationMinCosine,
  TypeOrmRecommendationCandidateReader,
} from '@/modules/recommendation/infrastructure';
import { RecommendationsController } from '@/modules/recommendation/presentation';

@Module({
  controllers: [RecommendationsController],
  providers: [
    TypeOrmRecommendationCandidateReader,
    { provide: RECOMMENDATION_CANDIDATE_READER, useExisting: TypeOrmRecommendationCandidateReader },
    {
      provide: GET_MY_RECOMMENDATIONS,
      useFactory: (reader: RecommendationCandidateReader) =>
        new GetMyRecommendationsUseCase(reader, readRecommendationMinCosine()),
      inject: [RECOMMENDATION_CANDIDATE_READER],
    },
  ],
})
export class RecommendationModule {}
