import { AppHttpException, createValidationPipe } from '@app/common';
import { BadRequestException, type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';

import { UnauthorizedError } from '@/modules/problems/application/errors/unauthorized.error';
import { readTrustedPrincipal } from '@/modules/problems/presentation/http/decorators/trusted-principal.decorator';
import { GET_MY_RECOMMENDATIONS } from '@/modules/recommendation/application/ports/in';
import { RecommendationsController } from '@/modules/recommendation/presentation/http';

const userId = '00000000-0000-4000-8000-000000000001';

describe('Recommendation HTTP contract', () => {
  let app: INestApplication;
  const execute = jest.fn().mockResolvedValue([]);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [RecommendationsController],
      providers: [{ provide: GET_MY_RECOMMENDATIONS, useValue: { execute } }],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => app.close());
  beforeEach(() => execute.mockClear());

  it('uses the trusted principal and rejects query and body input', async () => {
    const controller = app.get(RecommendationsController);
    function request(...rawHeaders: string[]): Request {
      return { rawHeaders } as Request;
    }
    expect(() => readTrustedPrincipal(request())).toThrow(UnauthorizedError);
    expect(() => readTrustedPrincipal(request('x-auth-user-id', 'bad'))).toThrow(UnauthorizedError);
    const principal = readTrustedPrincipal(request('x-auth-user-id', userId));
    const dtoTypes = Reflect.getMetadata(
      'design:paramtypes',
      RecommendationsController.prototype,
      'getMyRecommendations',
    ) as [ObjectConstructor, new () => object, ObjectConstructor];
    const metadata = { type: 'query' as const, metatype: dtoTypes[1] };
    const pipe = createValidationPipe();
    await expect(pipe.transform({ userId }, metadata)).rejects.toThrow(AppHttpException);
    await expect(controller.getMyRecommendations(principal, {}, { userId })).rejects.toThrow(
      BadRequestException,
    );
    expect(execute).not.toHaveBeenCalled();

    await expect(pipe.transform({}, metadata)).resolves.toEqual({});
    await expect(controller.getMyRecommendations(principal, {}, undefined)).resolves.toEqual({
      items: [],
    });
    expect(execute).toHaveBeenCalledWith(userId);
  });

  it('describes the public reason union in the endpoint document', () => {
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder().addBearerAuth().build());
    expect(doc.paths['/api/recommendations']?.get?.responses).toHaveProperty('200');
    const item = doc.components?.schemas?.RecommendationItemDto;
    expect(item).toMatchObject({
      properties: {
        reason: {
          oneOf: [
            { $ref: '#/components/schemas/NextInCourseReasonDto' },
            { $ref: '#/components/schemas/SimilarSemanticReasonDto' },
            { $ref: '#/components/schemas/SimilarTaxonomyReasonDto' },
          ],
        },
      },
    });
  });
});
