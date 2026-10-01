import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { Request, RequestStatus } from '../../domain/entities/request';
import { PERSON_DIRECTORY, type PersonDirectory } from '../ports/person-directory';
import { REQUEST_REPOSITORY, type RequestRepository } from '../ports/request.repository';

export interface ListRequestsCommand {
  condominiumId: string;
  userId: string;
  // Revisor vê todos os pedidos do condomínio; morador, apenas os próprios.
  canReview: boolean;
  status?: RequestStatus;
}

export interface RequestListItem {
  request: Request;
  // Nome atual de quem pediu: quem revisa precisa saber de quem são os dados que vão mudar.
  requesterName?: string;
}

@Injectable()
export class ListRequestsUseCase {
  constructor(
    @Inject(REQUEST_REPOSITORY) private readonly requests: RequestRepository,
    @Inject(PERSON_DIRECTORY) private readonly people: PersonDirectory,
  ) {}

  async execute(command: ListRequestsCommand, page: PageRequest): Promise<Page<RequestListItem>> {
    const result = await this.requests.findPage(
      {
        condominiumId: command.condominiumId,
        status: command.status,
        requestedByUserId: command.canReview ? undefined : command.userId,
      },
      page,
    );

    const requesters = [...new Set(result.data.map((request) => request.requestedByUserId))];
    const names = new Map(
      await Promise.all(
        requesters.map(
          async (userId) => [userId, (await this.people.findByUserId(userId))?.fullName] as const,
        ),
      ),
    );
    return {
      ...result,
      data: result.data.map((request) => ({
        request,
        requesterName: names.get(request.requestedByUserId),
      })),
    };
  }
}
