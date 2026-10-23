import { Body, Controller, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ErrorResponseDto } from '../../../../core/errors/error-response.dto';
import { InviteCondominiumManagerUseCase } from '../../application/use-cases/invite-condominium-manager.use-case';
import { PERMISSIONS } from '../../domain/permissions';
import {
  CreatedInvitationResponseDto,
  InviteManagerDto,
  toInvitationResponse,
} from '../dto/invitation.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { PlatformPermissionsGuard } from '../guards/platform-permissions.guard';
import { RequirePermissions } from '../require-permissions.decorator';

@ApiTags('platform')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ErrorResponseDto })
@UseGuards(JwtAuthGuard, PlatformPermissionsGuard)
@RequirePermissions(PERMISSIONS.platformTenantManage)
@Controller('platform/condominiums')
export class PlatformInvitationsController {
  constructor(private readonly inviteManager: InviteCondominiumManagerUseCase) {}

  @Post(':condominiumId/invitations')
  @ApiOperation({ summary: 'Convida o primeiro síndico do condomínio' })
  @ApiCreatedResponse({ type: CreatedInvitationResponseDto })
  @ApiNotFoundResponse({ type: ErrorResponseDto })
  @ApiConflictResponse({ type: ErrorResponseDto })
  async invite(
    @Param('condominiumId', ParseUUIDPipe) condominiumId: string,
    @Body() body: InviteManagerDto,
  ): Promise<CreatedInvitationResponseDto> {
    const result = await this.inviteManager.execute({ condominiumId, ...body });
    return {
      ...toInvitationResponse(result.invitation),
      token: result.token,
      emailSent: result.emailSent,
    };
  }
}
