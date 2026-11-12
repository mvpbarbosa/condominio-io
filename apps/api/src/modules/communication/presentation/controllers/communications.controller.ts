import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import { parseSort } from '../../../../core/pagination/page';
import { PageQueryDto } from '../../../../core/pagination/page.dto';
import type { CondominiumAccess } from '../../../identity/application/ports/authorization.repository';
import { PERMISSIONS } from '../../../identity/domain/permissions';
import {
  CONDOMINIUM_HEADER,
  type AuthenticatedUser,
} from '../../../identity/presentation/authenticated-request';
import { CurrentCondominium } from '../../../identity/presentation/current-condominium.decorator';
import { CurrentUser } from '../../../identity/presentation/current-user.decorator';
import { CondominiumContextGuard } from '../../../identity/presentation/guards/condominium-context.guard';
import { JwtAuthGuard } from '../../../identity/presentation/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../identity/presentation/guards/permissions.guard';
import { RequirePermissions } from '../../../identity/presentation/require-permissions.decorator';
import {
  CreateCommunicationUseCase,
  EditCommunicationUseCase,
  GetCommunicationUseCase,
  ListCommunicationsUseCase,
  PublishCommunicationUseCase,
} from '../../application/use-cases/communication.use-cases';
import {
  AddCommunicationImageUseCase,
  ListCommunicationImagesUseCase,
  RemoveCommunicationImageUseCase,
} from '../../application/use-cases/communication-image.use-cases';
import type { Communication } from '../../domain/entities/communication';
import {
  type CommunicationImage,
  IMAGE_CONTENT_TYPES,
} from '../../domain/entities/communication-image';
import {
  CommunicationImageResponseDto,
  CommunicationResponseDto,
  CreateCommunicationDto,
  EditCommunicationDto,
  PaginatedCommunicationsResponseDto,
} from '../dto/communication.dto';

const COMMUNICATION_SORT_FIELDS = ['createdAt'] as const;

function managesCommunications(condominium: CondominiumAccess): boolean {
  return condominium.permissions.includes(PERMISSIONS.communicationCreate);
}

function toResponse(communication: Communication): CommunicationResponseDto {
  return {
    id: communication.id,
    title: communication.title,
    body: communication.body,
    audiences: communication.audiences.map((audience) => ({ ...audience })),
    status: communication.isPublished ? 'PUBLISHED' : 'DRAFT',
    publishedAt: communication.publishedAt,
    createdBy: communication.createdBy,
    createdAt: communication.createdAt,
  };
}

// A listagem leva o arquivo em data URL; o envio responde só os dados, sem devolver o arquivo.
function toImageResponse(
  image: CommunicationImage,
  withData: boolean,
): CommunicationImageResponseDto {
  return {
    id: image.id,
    contentType: image.contentType,
    sizeBytes: image.sizeBytes,
    createdAt: image.createdAt,
    ...(withData ? { dataUrl: image.dataUrl } : {}),
  };
}

// Ler exige só membership ativa (docs/04); criar, editar e publicar exigem as permissões próprias.
@ApiTags('communications')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@Controller('communications')
export class CommunicationsController {
  constructor(
    private readonly createCommunication: CreateCommunicationUseCase,
    private readonly editCommunication: EditCommunicationUseCase,
    private readonly publishCommunication: PublishCommunicationUseCase,
    private readonly listCommunications: ListCommunicationsUseCase,
    private readonly getCommunication: GetCommunicationUseCase,
    private readonly addCommunicationImage: AddCommunicationImageUseCase,
    private readonly removeCommunicationImage: RemoveCommunicationImageUseCase,
    private readonly listCommunicationImages: ListCommunicationImagesUseCase,
  ) {}

  @Post()
  @RequirePermissions(PERMISSIONS.communicationCreate)
  @ApiOperation({ summary: 'Cria comunicado em rascunho' })
  @ApiCreatedResponse({ type: CommunicationResponseDto })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateCommunicationDto,
  ): Promise<CommunicationResponseDto> {
    return toResponse(
      await this.createCommunication.execute({
        condominiumId: condominium.condominiumId,
        userId: user.userId,
        title: body.title,
        body: body.body,
        audiences: body.audiences,
      }),
    );
  }

  @Patch(':communicationId')
  @RequirePermissions(PERMISSIONS.communicationCreate)
  @ApiOperation({ summary: 'Edita o rascunho' })
  @ApiOkResponse({ type: CommunicationResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async edit(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('communicationId', ParseUUIDPipe) communicationId: string,
    @Body() body: EditCommunicationDto,
  ): Promise<CommunicationResponseDto> {
    return toResponse(
      await this.editCommunication.execute({
        condominiumId: condominium.condominiumId,
        communicationId,
        title: body.title,
        body: body.body,
        audiences: body.audiences,
      }),
    );
  }

  @Post(':communicationId/publish')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.communicationPublish)
  @ApiOperation({ summary: 'Publica o comunicado para o público definido' })
  @ApiOkResponse({ type: CommunicationResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async publish(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('communicationId', ParseUUIDPipe) communicationId: string,
  ): Promise<CommunicationResponseDto> {
    return toResponse(
      await this.publishCommunication.execute({
        condominiumId: condominium.condominiumId,
        communicationId,
      }),
    );
  }

  @Get()
  @ApiOperation({ summary: 'Comunicados (morador vê os publicados para ele)' })
  @ApiOkResponse({ type: PaginatedCommunicationsResponseDto })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: PageQueryDto,
  ): Promise<PaginatedCommunicationsResponseDto> {
    const result = await this.listCommunications.execute(
      {
        condominiumId: condominium.condominiumId,
        userId: user.userId,
        canManage: managesCommunications(condominium),
      },
      {
        page: query.page,
        limit: query.limit,
        sort: parseSort(query.sort, COMMUNICATION_SORT_FIELDS),
      },
    );
    return { data: result.data.map(toResponse), meta: result.meta };
  }

  // O arquivo vai no corpo em binário, com o Content-Type da imagem: em JSON, base64 pesaria um
  // terço a mais no envio (ADR-0032).
  @Post(':communicationId/images')
  @RequirePermissions(PERMISSIONS.communicationCreate)
  @ApiOperation({ summary: 'Anexa uma imagem ao rascunho (JPEG, PNG ou WebP, até 1 MB)' })
  @ApiConsumes(...IMAGE_CONTENT_TYPES)
  @ApiBody({ schema: { type: 'string', format: 'binary' } })
  @ApiCreatedResponse({ type: CommunicationImageResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async addImage(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('communicationId', ParseUUIDPipe) communicationId: string,
    @Headers('content-type') contentType: string | undefined,
    @Body() body: unknown,
  ): Promise<CommunicationImageResponseDto> {
    const image = await this.addCommunicationImage.execute({
      condominiumId: condominium.condominiumId,
      communicationId,
      contentType: contentType ?? '',
      bytes: Buffer.isBuffer(body) ? body : new Uint8Array(),
    });
    return toImageResponse(image, false);
  }

  @Get(':communicationId/images')
  @ApiOperation({ summary: 'Imagens do comunicado, em data URL, para quem vê o comunicado' })
  @ApiOkResponse({ type: [CommunicationImageResponseDto] })
  async images(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('communicationId', ParseUUIDPipe) communicationId: string,
  ): Promise<CommunicationImageResponseDto[]> {
    const images = await this.listCommunicationImages.execute({
      condominiumId: condominium.condominiumId,
      userId: user.userId,
      canManage: managesCommunications(condominium),
      communicationId,
    });
    return images.map((image) => toImageResponse(image, true));
  }

  @Delete(':communicationId/images/:imageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.communicationCreate)
  @ApiOperation({ summary: 'Tira a imagem do rascunho' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ type: ErrorResponseDto })
  async removeImage(
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('communicationId', ParseUUIDPipe) communicationId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ): Promise<void> {
    await this.removeCommunicationImage.execute({
      condominiumId: condominium.condominiumId,
      communicationId,
      imageId,
    });
  }

  @Get(':communicationId')
  @ApiOperation({ summary: 'Comunicado' })
  @ApiOkResponse({ type: CommunicationResponseDto })
  async detail(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('communicationId', ParseUUIDPipe) communicationId: string,
  ): Promise<CommunicationResponseDto> {
    return toResponse(
      await this.getCommunication.execute({
        condominiumId: condominium.condominiumId,
        userId: user.userId,
        canManage: managesCommunications(condominium),
        communicationId,
      }),
    );
  }
}
