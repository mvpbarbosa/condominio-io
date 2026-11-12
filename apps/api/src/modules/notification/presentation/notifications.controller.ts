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
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsUUID } from 'class-validator';
import { PageMetaDto, PageQueryDto } from '../../../core/pagination/page.dto';
import type { AuthenticatedUser } from '../../identity/presentation/authenticated-request';
import { CurrentUser } from '../../identity/presentation/current-user.decorator';
import { JwtAuthGuard } from '../../identity/presentation/guards/jwt-auth.guard';
import {
  ListMyNotificationsUseCase,
  MarkAllNotificationsReadUseCase,
  MarkNotificationReadUseCase,
  MarkResourceNotificationsReadUseCase,
} from '../application/notification.use-cases';
import { NotificationType, type Notification } from '../domain/notification';

export class ListNotificationsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unreadOnly?: boolean;
}

export class NotificationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: NotificationType })
  type!: NotificationType;

  @ApiProperty({ example: { resourceId: 'uuid', condominiumId: 'uuid' } })
  payload!: Record<string, string>;

  @ApiProperty()
  read!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiPropertyOptional()
  readAt?: Date;
}

export class PaginatedNotificationsResponseDto {
  @ApiProperty({ type: () => [NotificationResponseDto] })
  data!: NotificationResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}

export class MarkResourceReadDto {
  @ApiProperty({ description: 'Id do comunicado, da reserva ou do pedido aberto na tela' })
  @IsUUID()
  resourceId!: string;
}

export class MarkAllReadResponseDto {
  @ApiProperty({ example: 3 })
  updated!: number;
}

function toResponse(notification: Notification): NotificationResponseDto {
  return {
    id: notification.id,
    type: notification.type,
    payload: notification.payload,
    read: notification.isRead,
    createdAt: notification.createdAt,
    readAt: notification.readAt,
  };
}

// Notificação é do usuário, não do condomínio: sem header de contexto, e o payload diz de qual
// condomínio veio.
@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly listNotifications: ListMyNotificationsUseCase,
    private readonly markRead: MarkNotificationReadUseCase,
    private readonly markAllRead: MarkAllNotificationsReadUseCase,
    private readonly markResourceRead: MarkResourceNotificationsReadUseCase,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Notificações do usuário, mais novas primeiro' })
  @ApiOkResponse({ type: PaginatedNotificationsResponseDto })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationsQueryDto,
  ): Promise<PaginatedNotificationsResponseDto> {
    const result = await this.listNotifications.execute(user.userId, query.unreadOnly ?? false, {
      page: query.page,
      limit: query.limit,
    });
    return { data: result.data.map(toResponse), meta: result.meta };
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Marca todas como lidas' })
  @ApiOkResponse({ type: MarkAllReadResponseDto })
  async readAll(@CurrentUser() user: AuthenticatedUser): Promise<MarkAllReadResponseDto> {
    return { updated: await this.markAllRead.execute(user.userId) };
  }

  @Post('read-by-resource')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Marca como lidas as notificações de um recurso que o usuário abriu' })
  @ApiOkResponse({ type: MarkAllReadResponseDto })
  async readByResource(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: MarkResourceReadDto,
  ): Promise<MarkAllReadResponseDto> {
    return { updated: await this.markResourceRead.execute(user.userId, body.resourceId) };
  }

  @Post(':notificationId/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Marca como lida' })
  @ApiNoContentResponse()
  async read(
    @CurrentUser() user: AuthenticatedUser,
    @Param('notificationId', ParseUUIDPipe) notificationId: string,
  ): Promise<void> {
    await this.markRead.execute(notificationId, user.userId);
  }
}
