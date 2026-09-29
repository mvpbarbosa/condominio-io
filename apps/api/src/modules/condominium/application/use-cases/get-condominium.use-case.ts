import { Inject, Injectable } from '@nestjs/common';
import type { Condominium } from '../../domain/entities/condominium';
import { CondominiumNotFoundError } from '../../domain/errors';
import {
  CONDOMINIUM_REPOSITORY,
  type CondominiumRepository,
} from '../ports/condominium.repository';

@Injectable()
export class GetCondominiumUseCase {
  constructor(
    @Inject(CONDOMINIUM_REPOSITORY) private readonly condominiums: CondominiumRepository,
  ) {}

  async execute(condominiumId: string, tenantId: string): Promise<Condominium> {
    const condominium = await this.condominiums.findByIdForTenant(condominiumId, tenantId);
    if (!condominium) {
      throw new CondominiumNotFoundError();
    }
    return condominium;
  }
}
