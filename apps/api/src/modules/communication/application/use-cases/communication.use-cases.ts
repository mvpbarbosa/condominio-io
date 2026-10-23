import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import { communicationReaches } from '../../domain/audience-reach.specification';
import { type Audience, Communication } from '../../domain/entities/communication';
import { AudienceTargetNotFoundError, CommunicationNotFoundError } from '../../domain/errors';
import { AUDIENCE_DIRECTORY, type AudienceDirectory } from '../ports/audience-directory';
import {
  COMMUNICATION_IMAGE_REPOSITORY,
  type CommunicationImageRepository,
} from '../ports/communication-image.repository';
import {
  COMMUNICATION_REPOSITORY,
  type CommunicationRepository,
} from '../ports/communication.repository';

async function loadCommunication(
  communications: CommunicationRepository,
  id: string,
  condominiumId: string,
): Promise<Communication> {
  const communication = await communications.findByIdForCondominium(id, condominiumId);
  if (!communication) {
    throw new CommunicationNotFoundError();
  }
  return communication;
}

async function assertTargets(
  audiences: AudienceDirectory,
  condominiumId: string,
  communication: Communication,
): Promise<void> {
  if (!(await audiences.targetsExist(condominiumId, communication.audiences))) {
    throw new AudienceTargetNotFoundError();
  }
}

export interface CreateCommunicationCommand {
  condominiumId: string;
  userId: string;
  title: string;
  body: string;
  audiences: Audience[];
}

@Injectable()
export class CreateCommunicationUseCase {
  constructor(
    @Inject(COMMUNICATION_REPOSITORY) private readonly communications: CommunicationRepository,
    @Inject(AUDIENCE_DIRECTORY) private readonly audiences: AudienceDirectory,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: CreateCommunicationCommand): Promise<Communication> {
    const communication = Communication.draft({
      condominiumId: command.condominiumId,
      title: command.title,
      body: command.body,
      audiences: command.audiences,
      createdBy: command.userId,
      now: this.clock.now(),
    });
    await assertTargets(this.audiences, command.condominiumId, communication);
    await this.communications.save(communication);
    return communication;
  }
}

export interface EditCommunicationCommand {
  condominiumId: string;
  communicationId: string;
  title?: string;
  body?: string;
  audiences?: Audience[];
}

@Injectable()
export class EditCommunicationUseCase {
  constructor(
    @Inject(COMMUNICATION_REPOSITORY) private readonly communications: CommunicationRepository,
    @Inject(AUDIENCE_DIRECTORY) private readonly audiences: AudienceDirectory,
  ) {}

  async execute(command: EditCommunicationCommand): Promise<Communication> {
    const communication = await loadCommunication(
      this.communications,
      command.communicationId,
      command.condominiumId,
    );
    communication.edit({ title: command.title, body: command.body, audiences: command.audiences });
    await assertTargets(this.audiences, command.condominiumId, communication);
    await this.communications.save(communication);
    return communication;
  }
}

@Injectable()
export class PublishCommunicationUseCase {
  constructor(
    @Inject(COMMUNICATION_REPOSITORY) private readonly communications: CommunicationRepository,
    @Inject(COMMUNICATION_IMAGE_REPOSITORY) private readonly images: CommunicationImageRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  // A trava das imagens: o que sai publicado são as imagens daquele instante, sem uma entrando
  // ou saindo no meio.
  async execute(command: {
    condominiumId: string;
    communicationId: string;
  }): Promise<Communication> {
    const communication = await this.transaction.run(async () => {
      await this.images.lockCommunication(command.communicationId);
      const draft = await loadCommunication(
        this.communications,
        command.communicationId,
        command.condominiumId,
      );
      draft.publish(this.clock.now());
      await this.communications.save(draft);
      return draft;
    });
    await this.events.publishAll(communication.pullDomainEvents());
    return communication;
  }
}

export interface ReadCommunicationsCommand {
  condominiumId: string;
  userId: string;
  // Quem cria comunicados vê todos, inclusive rascunhos; os demais, só o que foi publicado para eles.
  canManage: boolean;
}

@Injectable()
export class ListCommunicationsUseCase {
  constructor(
    @Inject(COMMUNICATION_REPOSITORY) private readonly communications: CommunicationRepository,
    @Inject(AUDIENCE_DIRECTORY) private readonly audiences: AudienceDirectory,
  ) {}

  async execute(
    command: ReadCommunicationsCommand,
    page: PageRequest,
  ): Promise<Page<Communication>> {
    const reach = command.canManage
      ? null
      : await this.audiences.reachOf(command.userId, command.condominiumId);
    return this.communications.findPage({ condominiumId: command.condominiumId, reach }, page);
  }
}

@Injectable()
export class GetCommunicationUseCase {
  constructor(
    @Inject(COMMUNICATION_REPOSITORY) private readonly communications: CommunicationRepository,
    @Inject(AUDIENCE_DIRECTORY) private readonly audiences: AudienceDirectory,
  ) {}

  // Fora do público, o comunicado responde como inexistente.
  async execute(
    command: ReadCommunicationsCommand & { communicationId: string },
  ): Promise<Communication> {
    const communication = await loadCommunication(
      this.communications,
      command.communicationId,
      command.condominiumId,
    );
    if (command.canManage) return communication;

    const reach = await this.audiences.reachOf(command.userId, command.condominiumId);
    if (!communication.isPublished || !communicationReaches(communication, reach)) {
      throw new CommunicationNotFoundError();
    }
    return communication;
  }
}
