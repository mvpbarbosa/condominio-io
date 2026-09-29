import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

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

export class MembershipResponseDto {
  @ApiProperty()
  condominiumId!: string;

  @ApiProperty({ example: 'ACTIVE' })
  status!: string;

  @ApiProperty({ type: [String] })
  roleIds!: readonly string[];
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
}
