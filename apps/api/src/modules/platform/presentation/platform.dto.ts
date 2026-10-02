import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { PageMetaDto, PageQueryDto } from '../../../core/pagination/page.dto';
import { SubscriptionStatus } from '../domain/entities/subscription';
import { TenantStatus } from '../domain/entities/tenant';

const PRICE_PATTERN = /^\d{1,8}(\.\d{1,2})?$/;

export class CreateTenantDto {
  @ApiProperty({ example: 'Administradora Aurora' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;
}

export class UpdateTenantDto {
  @ApiPropertyOptional({ example: 'Administradora Aurora' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({
    enum: TenantStatus,
    description: 'Suspenso ou cancelado corta o acesso dos usuários do tenant',
  })
  @IsOptional()
  @IsEnum(TenantStatus)
  status?: TenantStatus;
}

export class ListTenantsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: TenantStatus })
  @IsOptional()
  @IsEnum(TenantStatus)
  status?: TenantStatus;
}

export class TenantSubscriptionDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  planId!: string;

  @ApiProperty({ example: 'Essencial' })
  planName!: string;

  @ApiProperty({ enum: SubscriptionStatus })
  status!: SubscriptionStatus;

  @ApiProperty()
  currentPeriodEnd!: Date;
}

export class TenantResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Administradora Aurora' })
  name!: string;

  @ApiProperty({ enum: TenantStatus })
  status!: TenantStatus;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty({ example: 2 })
  condominiumCount!: number;

  @ApiPropertyOptional({ type: () => TenantSubscriptionDto, description: 'Assinatura aberta' })
  subscription?: TenantSubscriptionDto;
}

export class TenantCondominiumDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Residencial Aurora' })
  name!: string;

  @ApiProperty({ example: 'ACTIVE' })
  status!: string;
}

export class TenantDetailResponseDto extends TenantResponseDto {
  @ApiProperty({ type: () => [TenantCondominiumDto] })
  condominiums!: TenantCondominiumDto[];
}

export class PaginatedTenantsResponseDto {
  @ApiProperty({ type: () => [TenantResponseDto] })
  data!: TenantResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}

export class CreatePlanDto {
  @ApiProperty({ example: 'Essencial' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  @ApiProperty({ example: '149.90', description: 'Reais, com até duas casas decimais' })
  @IsString()
  @Matches(PRICE_PATTERN)
  price!: string;

  @ApiPropertyOptional({
    example: { units: 80 },
    description: 'Limites comerciais; ainda não são aplicados (decisão em aberto)',
  })
  @IsOptional()
  @IsObject()
  limits?: Record<string, unknown>;
}

export class UpdatePlanDto extends PartialType(CreatePlanDto) {}

export class PlanResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Essencial' })
  name!: string;

  @ApiProperty({ example: '149.90' })
  price!: string;

  @ApiProperty({ example: { units: 80 } })
  limits!: Record<string, unknown>;

  @ApiProperty()
  createdAt!: Date;
}

export class StartSubscriptionDto {
  @ApiProperty()
  @IsUUID()
  planId!: string;

  @ApiProperty({ enum: [SubscriptionStatus.Trialing, SubscriptionStatus.Active] })
  @IsIn([SubscriptionStatus.Trialing, SubscriptionStatus.Active])
  status!: SubscriptionStatus;

  @ApiProperty({ example: '2026-10-30T12:00:00.000Z' })
  @IsDateString()
  currentPeriodEnd!: string;
}

export class UpdateSubscriptionDto {
  @ApiPropertyOptional({
    enum: SubscriptionStatus,
    description: 'O que a cobrança externa informou',
  })
  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  @ApiPropertyOptional({ example: '2026-11-30T12:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  currentPeriodEnd?: string;

  @ApiPropertyOptional({ description: 'Troca de plano' })
  @IsOptional()
  @IsUUID()
  planId?: string;
}

export class SubscriptionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty()
  planId!: string;

  @ApiProperty({ enum: SubscriptionStatus })
  status!: SubscriptionStatus;

  @ApiProperty()
  currentPeriodEnd!: Date;

  @ApiProperty()
  createdAt!: Date;
}
