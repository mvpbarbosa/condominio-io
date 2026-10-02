import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { CreateRequestUseCase } from '../../application/use-cases/create-request.use-case';
import { ListRequestsUseCase } from '../../application/use-cases/list-requests.use-case';
import {
  ReviewDecision,
  ReviewRequestUseCase,
} from '../../application/use-cases/review-request.use-case';
import type { Request } from '../../domain/entities/request';
import {
  CreateRequestDto,
  ListRequestsQueryDto,
  PaginatedRequestsResponseDto,
  RequestResponseDto,
} from '../dto/people.dto';

const REQUEST_SORT_FIELDS = ['createdAt'] as const;

function toResponse(request: Request, requesterName?: string): RequestResponseDto {
  return {
    id: request.id,
    type: request.type,
    payload: request.payload,
    status: request.status,
    requestedByUserId: request.requestedByUserId,
    requesterName,
    reviewedByUserId: request.reviewedByUserId,
    reviewedAt: request.reviewedAt,
    createdAt: request.createdAt,
  };
}

// Abrir e listar pedidos exige só membership ativa (autoatendimento, docs/04); revisar exige
// request.review.
@ApiTags('requests')
@ApiBearerAuth()
@ApiHeader({ name: CONDOMINIUM_HEADER, required: true, description: 'Condomínio do contexto' })
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, CondominiumContextGuard, PermissionsGuard)
@Controller('requests')
export class RequestsController {
  constructor(
    private readonly createRequest: CreateRequestUseCase,
    private readonly listRequests: ListRequestsUseCase,
    private readonly reviewRequest: ReviewRequestUseCase,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Abre pedido de alteração dos próprios dados' })
  @ApiCreatedResponse({ type: RequestResponseDto })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Body() body: CreateRequestDto,
  ): Promise<RequestResponseDto> {
    const request = await this.createRequest.execute({
      condominiumId: condominium.condominiumId,
      requestedByUserId: user.userId,
      type: body.type,
      payload: body.payload,
    });
    return toResponse(request);
  }

  @Get()
  @ApiOperation({ summary: 'Pedidos do condomínio (morador vê só os próprios)' })
  @ApiOkResponse({ type: PaginatedRequestsResponseDto })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Query() query: ListRequestsQueryDto,
  ): Promise<PaginatedRequestsResponseDto> {
    const result = await this.listRequests.execute(
      {
        condominiumId: condominium.condominiumId,
        userId: user.userId,
        canReview: condominium.permissions.includes(PERMISSIONS.requestReview),
        status: query.status,
      },
      { page: query.page, limit: query.limit, sort: parseSort(query.sort, REQUEST_SORT_FIELDS) },
    );
    return {
      data: result.data.map((item) => toResponse(item.request, item.requesterName)),
      meta: result.meta,
    };
  }

  @Post(':requestId/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.requestReview)
  @ApiOperation({ summary: 'Aprova o pedido e aplica a alteração' })
  @ApiOkResponse({ type: RequestResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async approve(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ): Promise<RequestResponseDto> {
    return toResponse(
      await this.reviewRequest.execute({
        condominiumId: condominium.condominiumId,
        requestId,
        reviewerUserId: user.userId,
        decision: ReviewDecision.Approve,
      }),
    );
  }

  @Post(':requestId/reject')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.requestReview)
  @ApiOperation({ summary: 'Rejeita o pedido' })
  @ApiOkResponse({ type: RequestResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async reject(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentCondominium() condominium: CondominiumAccess,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ): Promise<RequestResponseDto> {
    return toResponse(
      await this.reviewRequest.execute({
        condominiumId: condominium.condominiumId,
        requestId,
        reviewerUserId: user.userId,
        decision: ReviewDecision.Reject,
      }),
    );
  }
}
