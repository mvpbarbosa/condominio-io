import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PageMetaDto, PageQueryDto } from '../../../../core/pagination/page.dto';
import { UnitUsageReason } from '../../application/ports/unit-usage';
import { UnitType } from '../../domain/entities/unit';

export class AddressDto {
  @ApiProperty({ example: 'Rua das Palmeiras' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  street!: string;

  @ApiProperty({ example: '1000' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  number!: string;

  @ApiPropertyOptional({ example: 'Portaria A' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  complement?: string;

  @ApiProperty({ example: 'Centro' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  district!: string;

  @ApiProperty({ example: 'São Paulo' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  city!: string;

  @ApiProperty({ example: 'SP' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2)
  state!: string;

  @ApiProperty({ example: '01311000' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(9)
  zipCode!: string;
}

export class CreateCondominiumDto {
  @ApiProperty({ description: 'Tenant dono do condomínio' })
  @IsUUID()
  tenantId!: string;

  @ApiProperty({ example: 'Residencial Boa Vista' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ example: 'Condomínio Residencial Boa Vista LTDA' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  legalName!: string;

  @ApiProperty({ example: '11222333000181', description: 'CNPJ, com ou sem máscara' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(18)
  document!: string;

  @ApiProperty({ type: () => AddressDto })
  @ValidateNested()
  @Type(() => AddressDto)
  address!: AddressDto;

  @ApiPropertyOptional({ example: '+5511987654321' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ example: 'contato@boavista.com.br' })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @ApiPropertyOptional({
    example: 'America/Sao_Paulo',
    description: 'Fuso IANA; padrão America/Sao_Paulo',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}

export class CreateBlockDto {
  @ApiProperty({ example: 'Torre A' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  name!: string;
}

export class CreateUnitDto {
  @ApiProperty({ example: '101' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  identifier!: string;

  @ApiPropertyOptional({ description: 'Bloco da unidade, quando o condomínio tem blocos' })
  @IsOptional()
  @IsUUID()
  blockId?: string;

  @ApiPropertyOptional({ enum: UnitType, default: UnitType.Apartment })
  @IsOptional()
  @IsEnum(UnitType)
  type?: UnitType;
}

export class CreateUnitsInBulkDto {
  @ApiProperty({
    example: ['101', '102', '201', '202'],
    description: 'Identificações das unidades; as repetidas contam uma vez',
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(20, { each: true })
  identifiers!: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Blocos que recebem a mesma lista; obrigatório quando o condomínio tem blocos',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  blockIds?: string[];

  @ApiPropertyOptional({ enum: UnitType, default: UnitType.Apartment })
  @IsOptional()
  @IsEnum(UnitType)
  type?: UnitType;
}

export class DeleteUnitsDto {
  @ApiProperty({ type: [String], description: 'Unidades a apagar, até 1000' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(1000)
  @IsUUID('all', { each: true })
  unitIds!: string[];
}

export class KeptUnitDto {
  @ApiProperty()
  unitId!: string;

  @ApiProperty({ example: '101' })
  identifier!: string;

  @ApiPropertyOptional()
  blockId?: string;

  @ApiProperty({ enum: UnitUsageReason, isArray: true, description: 'Por que a unidade ficou' })
  reasons!: UnitUsageReason[];
}

export class DeleteUnitsResponseDto {
  @ApiProperty({ type: [String], description: 'Unidades apagadas' })
  deleted!: string[];

  @ApiProperty({ type: () => [KeptUnitDto] })
  kept!: KeptUnitDto[];
}

export class MoveUnitDto {
  @ApiProperty({ description: 'Bloco que passa a ter a unidade' })
  @IsUUID()
  blockId!: string;
}

export class ListUnitsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: 'Filtra as unidades de um bloco' })
  @IsOptional()
  @IsUUID()
  blockId?: string;
}

export class CondominiumResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  tenantId!: string;

  @ApiProperty({ example: 'Residencial Boa Vista' })
  name!: string;

  @ApiProperty({ example: 'Condomínio Residencial Boa Vista LTDA' })
  legalName!: string;

  @ApiProperty({ example: '11.222.333/0001-81' })
  document!: string;

  @ApiProperty({ type: () => AddressDto })
  address!: AddressDto;

  @ApiProperty({ example: 'ACTIVE' })
  status!: string;

  @ApiProperty({ example: 'America/Sao_Paulo' })
  timezone!: string;

  @ApiPropertyOptional({ example: '+5511987654321' })
  phone?: string;

  @ApiPropertyOptional({ example: 'contato@boavista.com.br' })
  email?: string;
}

export class BlockResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'Torre A' })
  name!: string;
}

export class CreatedBlockResponseDto extends BlockResponseDto {
  @ApiProperty({ example: 0, description: 'Unidades sem bloco que passaram para o primeiro bloco' })
  adoptedUnits!: number;
}

export class UnitResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: '101' })
  identifier!: string;

  @ApiPropertyOptional()
  blockId?: string;

  @ApiProperty({ enum: UnitType })
  type!: UnitType;

  @ApiProperty({ example: 'ACTIVE' })
  status!: string;
}

export class SkippedUnitDto {
  @ApiPropertyOptional()
  blockId?: string;

  @ApiProperty({ example: '101' })
  identifier!: string;
}

export class BulkUnitsResponseDto {
  @ApiProperty({ type: () => [UnitResponseDto] })
  created!: UnitResponseDto[];

  @ApiProperty({ type: () => [SkippedUnitDto], description: 'Já existiam no bloco' })
  skipped!: SkippedUnitDto[];
}

export class PaginatedUnitsResponseDto {
  @ApiProperty({ type: () => [UnitResponseDto] })
  data!: UnitResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}
