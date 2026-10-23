import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '../../../../shared/domain/value-objects/password';
import { type Invitation, InvitationChannel } from '../../domain/entities/invitation';

export class CreateInvitationDto {
  @ApiProperty({ example: 'Maria da Silva' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: 'maria@exemplo.com' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ example: '+5511987654321' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiProperty({
    example: '39053344705',
    description: 'Obrigatório: todo acesso tem CPF, e o de quem já está em Moradores liga o acesso',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(14)
  cpf!: string;

  @ApiPropertyOptional({ enum: InvitationChannel, default: InvitationChannel.Email })
  @IsOptional()
  @IsEnum(InvitationChannel)
  channel?: InvitationChannel;

  @ApiPropertyOptional({ example: 'onboarding' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  context?: string;

  @ApiPropertyOptional({
    description:
      'Papel que o aceite concede; exige role.manage. Sem ele, o convidado entra como morador',
  })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

export class AcceptInvitationDto {
  @ApiProperty({ minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password!: string;
}

export class InvitationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  personId!: string;

  @ApiProperty({ enum: InvitationChannel })
  channel!: InvitationChannel;

  @ApiProperty({ example: 'maria@exemplo.com' })
  destination!: string;

  @ApiProperty({ example: 'PENDING' })
  status!: string;

  @ApiProperty({ example: 'onboarding' })
  context!: string;

  @ApiPropertyOptional({ description: 'Papel que o aceite concede' })
  roleId?: string;

  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty()
  createdAt!: Date;
}

export class CreatedInvitationResponseDto extends InvitationResponseDto {
  @ApiProperty({
    description: 'Token do convite, devolvido uma única vez para quem convida repassar o link',
  })
  token!: string;

  @ApiProperty({ description: 'O link também foi enviado por email para o convidado' })
  emailSent!: boolean;
}

// A plataforma convida o primeiro administrador: papel, canal e contexto são fixos.
export class InviteManagerDto extends PickType(CreateInvitationDto, [
  'fullName',
  'email',
  'phone',
  'cpf',
] as const) {}

export function toInvitationResponse(invitation: Invitation): InvitationResponseDto {
  return {
    id: invitation.id,
    personId: invitation.personId,
    channel: invitation.channel,
    destination: invitation.destination,
    status: invitation.status,
    context: invitation.context,
    roleId: invitation.roleId,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
  };
}
