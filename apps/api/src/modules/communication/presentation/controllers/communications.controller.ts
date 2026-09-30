import {
  Body,
  Controller,
  Get,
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
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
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
import type { Communication } from '../../domain/entities/communication';
import {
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
