import { Inject, Injectable } from '@nestjs/common';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import type { Communication } from '../../domain/entities/communication';
import {
  CommunicationImage,
  MAX_IMAGES_PER_COMMUNICATION,
} from '../../domain/entities/communication-image';
import {
  CommunicationAlreadyPublishedError,
  CommunicationImageLimitError,
  CommunicationImageNotFoundError,
  CommunicationNotFoundError,
} from '../../domain/errors';
import {
  COMMUNICATION_IMAGE_REPOSITORY,
  type CommunicationImageRepository,
} from '../ports/communication-image.repository';
import {
  COMMUNICATION_REPOSITORY,
  type CommunicationRepository,
} from '../ports/communication.repository';
import { GetCommunicationUseCase, type ReadCommunicationsCommand } from './communication.use-cases';

// Imagem faz parte do que é publicado: depois de publicar, não entra nem sai nenhuma (docs/01).
async function loadDraft(
  communications: CommunicationRepository,
  communicationId: string,
  condominiumId: string,
): Promise<Communication> {
  const communication = await communications.findByIdForCondominium(communicationId, condominiumId);
  if (!communication) {
    throw new CommunicationNotFoundError();
  }
  if (communication.isPublished) {
    throw new CommunicationAlreadyPublishedError();
  }
  return communication;
}

export interface AddCommunicationImageCommand {
  condominiumId: string;
  communicationId: string;
  contentType: string;
  bytes: Uint8Array;
}

@Injectable()
export class AddCommunicationImageUseCase {
  constructor(
    @Inject(COMMUNICATION_REPOSITORY) private readonly communications: CommunicationRepository,
    @Inject(COMMUNICATION_IMAGE_REPOSITORY) private readonly images: CommunicationImageRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: AddCommunicationImageCommand): Promise<CommunicationImage> {
    const image = CommunicationImage.create({
      communicationId: command.communicationId,
      contentType: command.contentType,
      bytes: command.bytes,
      now: this.clock.now(),
    });
    // A trava é a mesma da publicação: imagem não entra no meio de um publicar.
    return this.transaction.run(async () => {
      await this.images.lockCommunication(command.communicationId);
      await loadDraft(this.communications, command.communicationId, command.condominiumId);
      if (
        (await this.images.countForCommunication(command.communicationId)) >=
        MAX_IMAGES_PER_COMMUNICATION
      ) {
        throw new CommunicationImageLimitError();
      }
      await this.images.save(image);
      return image;
    });
  }
}

@Injectable()
export class RemoveCommunicationImageUseCase {
  constructor(
    @Inject(COMMUNICATION_REPOSITORY) private readonly communications: CommunicationRepository,
    @Inject(COMMUNICATION_IMAGE_REPOSITORY) private readonly images: CommunicationImageRepository,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
  ) {}

  execute(command: {
    condominiumId: string;
    communicationId: string;
    imageId: string;
  }): Promise<void> {
    return this.transaction.run(async () => {
      await this.images.lockCommunication(command.communicationId);
      await loadDraft(this.communications, command.communicationId, command.condominiumId);
      if (!(await this.images.delete(command.imageId, command.communicationId))) {
        throw new CommunicationImageNotFoundError();
      }
    });
  }
}

// Vê as imagens quem vê o comunicado: a mesma regra de público do detalhe.
@Injectable()
export class ListCommunicationImagesUseCase {
  constructor(
    private readonly getCommunication: GetCommunicationUseCase,
    @Inject(COMMUNICATION_IMAGE_REPOSITORY) private readonly images: CommunicationImageRepository,
  ) {}

  async execute(
    command: ReadCommunicationsCommand & { communicationId: string },
  ): Promise<CommunicationImage[]> {
    const communication = await this.getCommunication.execute(command);
    return this.images.findForCommunication(communication.id);
  }
}
