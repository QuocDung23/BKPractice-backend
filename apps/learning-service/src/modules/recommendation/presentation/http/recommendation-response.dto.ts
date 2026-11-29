import { PROBLEM_TYPES } from '@app/contracts';
import { ApiProperty, getSchemaPath } from '@nestjs/swagger';

import { difficultyLadder, type Recommendation } from '@/modules/recommendation/domain';

class PublicReferenceDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() slug!: string;
  @ApiProperty() title!: string;
}

class TaxonomyReferenceDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
}

class RecommendedProblemDto extends PublicReferenceDto {
  @ApiProperty({ enum: PROBLEM_TYPES }) problemType!: Recommendation['problem']['problemType'];
  @ApiProperty({ enum: difficultyLadder }) difficulty!: Recommendation['problem']['difficulty'];
}

class NextInCourseReasonDto {
  @ApiProperty({ enum: ['NEXT_IN_COURSE'] }) type!: 'NEXT_IN_COURSE';
  @ApiProperty({ type: PublicReferenceDto }) course!: PublicReferenceDto;
}

class SimilarSemanticReasonDto {
  @ApiProperty({ enum: ['SIMILAR_SEMANTIC'] }) type!: 'SIMILAR_SEMANTIC';
  @ApiProperty({ type: PublicReferenceDto }) basisProblem!: PublicReferenceDto;
}

class SimilarTaxonomyReasonDto {
  @ApiProperty({ enum: ['SIMILAR_TOPIC_TAG'] }) type!: 'SIMILAR_TOPIC_TAG';
  @ApiProperty({ type: [TaxonomyReferenceDto] }) topics!: TaxonomyReferenceDto[];
  @ApiProperty({ type: [TaxonomyReferenceDto] }) tags!: TaxonomyReferenceDto[];
}

export const recommendationReasonModels = [
  NextInCourseReasonDto,
  SimilarSemanticReasonDto,
  SimilarTaxonomyReasonDto,
];

class RecommendationItemDto {
  @ApiProperty({ type: RecommendedProblemDto }) problem!: Recommendation['problem'];

  @ApiProperty({
    oneOf: recommendationReasonModels.map((model) => ({ $ref: getSchemaPath(model) })),
    discriminator: {
      propertyName: 'type',
      mapping: {
        NEXT_IN_COURSE: getSchemaPath(NextInCourseReasonDto),
        SIMILAR_SEMANTIC: getSchemaPath(SimilarSemanticReasonDto),
        SIMILAR_TOPIC_TAG: getSchemaPath(SimilarTaxonomyReasonDto),
      },
    },
  })
  reason!: Recommendation['reason'];
}

export class RecommendationsResponseDto {
  @ApiProperty({ type: [RecommendationItemDto], maxItems: 10 })
  items!: readonly Recommendation[];
}
