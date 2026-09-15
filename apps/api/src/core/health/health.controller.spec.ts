import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { HealthController } from './health.controller';
import { HealthModule } from './health.module';

describe('HealthController', () => {
  it('responde status ok no liveness', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [HealthModule] }).compile();

    expect(moduleRef.get(HealthController).live()).toEqual({ status: 'ok' });
  });
});
