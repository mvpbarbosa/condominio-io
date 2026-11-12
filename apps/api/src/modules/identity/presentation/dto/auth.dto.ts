import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from '../../../../shared/domain/value-objects/password';

export class ChangePasswordDto {
  @ApiProperty({ description: 'Senha atual, para confirmar que é a própria pessoa' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_PASSWORD_LENGTH)
  currentPassword!: string;

  @ApiProperty({ minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  newPassword!: string;
}

// O formato do email é validado no value object do domínio; aqui só o básico de transporte.
export class LoginDto {
  @ApiProperty({ example: 'morador@condominio.io' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: 'senha-do-morador' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}

export class RequestPasswordResetDto {
  @ApiProperty({ example: 'morador@condominio.io' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  email!: string;
}

export class PasswordResetAvailabilityDto {
  @ApiProperty({
    example: true,
    description: 'Falso quando o ambiente não envia email: não há como recuperar a senha por ele',
  })
  available!: boolean;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Token do link enviado por email' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  token!: string;

  @ApiProperty({ minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password!: string;
}

export class RefreshSessionDto {
  @ApiProperty({ description: 'Refresh token recebido no login' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  refreshToken!: string;
}

export class SessionResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty({ example: 900 })
  accessTokenExpiresInSeconds!: number;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: '2026-10-25T12:00:00.000Z' })
  refreshTokenExpiresAt!: Date;
}

export class MembershipRoleResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'sindico' })
  name!: string;
}

export class MembershipResponseDto {
  @ApiProperty()
  condominiumId!: string;

  @ApiProperty({ example: 'Residencial Aurora' })
  condominiumName!: string;

  @ApiProperty({ example: 'America/Sao_Paulo' })
  timezone!: string;

  @ApiProperty({ example: 'ACTIVE' })
  status!: string;

  @ApiProperty({ type: [String] })
  roleIds!: readonly string[];

  @ApiProperty({ type: () => [MembershipRoleResponseDto] })
  roles!: MembershipRoleResponseDto[];

  @ApiProperty({
    type: [String],
    description: 'Para montar a navegação; o servidor confere a permissão em cada requisição',
  })
  permissions!: string[];
}

export class MePersonResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Maria da Silva' })
  fullName!: string;

  @ApiPropertyOptional({ example: '+5511987654321' })
  phone?: string;

  @ApiPropertyOptional({ example: '4725', description: 'Apenas os últimos dígitos do CPF' })
  cpfLast4?: string;
}

export class MeResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'morador@condominio.io' })
  email!: string;

  @ApiProperty({ example: 'ACTIVE' })
  status!: string;

  @ApiProperty({ type: () => MePersonResponseDto })
  person!: MePersonResponseDto;

  @ApiProperty({ type: () => [MembershipResponseDto] })
  memberships!: MembershipResponseDto[];

  @ApiProperty({ type: [String], example: [] })
  platformPermissions!: string[];
}
