import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  Query,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiExtraModels,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { TrustedPrincipal } from '@/modules/problems/presentation/http/decorators/trusted-principal.decorator';
import { ProblemExceptionFilter } from '@/modules/problems/presentation/http/filters/problem-exception.filter';
import { TrustedPrincipalGuard } from '@/modules/problems/presentation/http/guards/trusted-principal.guard';
import {
  GET_MY_RECOMMENDATIONS,
  type IGetMyRecommendationsPortIn,
} from '@/modules/recommendation/application/ports/in';
import {
  recommendationReasonModels,
  RecommendationsResponseDto,
} from '@/modules/recommendation/presentation/http/recommendation-response.dto';

class NoRecommendationQueryDto {}

@ApiTags('recommendations')
@ApiExtraModels(...recommendationReasonModels)
@ApiBearerAuth()
@ApiBadRequestResponse({ description: 'Query parameters or request body are unsupported.' })
@ApiUnauthorizedResponse({ description: 'Missing or malformed trusted principal.' })
@UseGuards(TrustedPrincipalGuard)
@UseFilters(ProblemExceptionFilter)
@Controller('api/recommendations')
export class RecommendationsController {
  constructor(
    @Inject(GET_MY_RECOMMENDATIONS) private readonly recommendations: IGetMyRecommendationsPortIn,
  ) {}

  @Get()
  @ApiOkResponse({ type: RecommendationsResponseDto })
  async getMyRecommendations(
    @TrustedPrincipal() principal: { readonly userId: string },
    @Query() _query: NoRecommendationQueryDto,
    @Body() body: unknown,
  ): Promise<RecommendationsResponseDto> {
    if (
      body !== undefined &&
      (body === null ||
        typeof body !== 'object' ||
        Array.isArray(body) ||
        Object.keys(body).length > 0)
    ) {
      throw new BadRequestException('This route accepts no request body.');
    }
    const items = await this.recommendations.execute(principal.userId);
    return { items };
  }
}
