import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { MeView, MembershipView } from '../../application/dto/me.view';
import { GetMeUseCase } from '../../application/use-cases/get-me.use-case';
import type { AuthenticatedUser } from '../authenticated-request';
import { CurrentUser } from '../current-user.decorator';
import { MembershipResponseDto, MeResponseDto } from '../dto/auth.dto';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';

@ApiTags('me')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me')
export class MeController {
  constructor(private readonly getMe: GetMeUseCase) {}

  @Get()
  @ApiOperation({ summary: 'Dados do usuário autenticado' })
  @ApiOkResponse({ type: MeResponseDto })
  me(@CurrentUser() user: AuthenticatedUser): Promise<MeView> {
    return this.getMe.execute({ userId: user.userId, tenantId: user.tenantId });
  }

  @Get('memberships')
  @ApiOperation({ summary: 'Condomínios em que o usuário tem vínculo ativo' })
  @ApiOkResponse({ type: [MembershipResponseDto] })
  memberships(@CurrentUser() user: AuthenticatedUser): Promise<MembershipView[]> {
    return this.getMe.listMemberships(user.userId);
  }
}
