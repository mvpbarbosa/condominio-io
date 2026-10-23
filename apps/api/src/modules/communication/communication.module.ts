import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { AUDIENCE_DIRECTORY } from './application/ports/audience-directory';
import { COMMUNICATION_IMAGE_REPOSITORY } from './application/ports/communication-image.repository';
import { COMMUNICATION_REPOSITORY } from './application/ports/communication.repository';
import {
  CreateCommunicationUseCase,
  EditCommunicationUseCase,
  GetCommunicationUseCase,
  ListCommunicationsUseCase,
  PublishCommunicationUseCase,
} from './application/use-cases/communication.use-cases';
import {
  AddCommunicationImageUseCase,
  ListCommunicationImagesUseCase,
  RemoveCommunicationImageUseCase,
} from './application/use-cases/communication-image.use-cases';
import { PrismaAudienceDirectory } from './infrastructure/prisma/prisma-audience.directory';
import { PrismaCommunicationImageRepository } from './infrastructure/prisma/prisma-communication-image.repository';
import { PrismaCommunicationRepository } from './infrastructure/prisma/prisma-communication.repository';
import { CommunicationsController } from './presentation/controllers/communications.controller';

@Module({
  imports: [IdentityModule],
  controllers: [CommunicationsController],
  providers: [
    CreateCommunicationUseCase,
    EditCommunicationUseCase,
    PublishCommunicationUseCase,
    ListCommunicationsUseCase,
    GetCommunicationUseCase,
    AddCommunicationImageUseCase,
    RemoveCommunicationImageUseCase,
    ListCommunicationImagesUseCase,
    { provide: COMMUNICATION_REPOSITORY, useClass: PrismaCommunicationRepository },
    { provide: COMMUNICATION_IMAGE_REPOSITORY, useClass: PrismaCommunicationImageRepository },
    { provide: AUDIENCE_DIRECTORY, useClass: PrismaAudienceDirectory },
  ],
  // Notificação resolve os destinatários de um comunicado publicado pelos mesmos ports.
  exports: [COMMUNICATION_REPOSITORY, AUDIENCE_DIRECTORY],
})
export class CommunicationModule {}
