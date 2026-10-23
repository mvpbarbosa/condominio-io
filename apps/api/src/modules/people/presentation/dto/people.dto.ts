import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PageMetaDto, PageQueryDto } from '../../../../core/pagination/page.dto';
import { RelationType } from '../../domain/entities/person-unit';
import { RequestStatus, RequestType } from '../../domain/entities/request';

export class CreateResidentDto {
  @ApiProperty({ example: 'Maria da Silva' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName!: string;

  @ApiProperty()
  @IsUUID()
  unitId!: string;

  @ApiProperty({ enum: RelationType })
  @IsEnum(RelationType)
  relationType!: RelationType;

  @ApiPropertyOptional({ example: '+5511987654321' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @ApiPropertyOptional({ example: '39053344705' })
  @IsOptional()
  @IsString()
  @MaxLength(14)
  cpf?: string;

  @ApiPropertyOptional({ example: '2026-10-01', description: 'Padrão: hoje' })
  @IsOptional()
  @IsDateString({ strict: true })
  startDate?: string;
}

export class LookupResidentDto {
  @ApiProperty({ example: '39053344705', description: 'CPF com ou sem máscara' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(14)
  cpf!: string;
}

export class ResidentMatchUnitDto {
  @ApiProperty()
  unitId!: string;

  @ApiProperty({ example: '101' })
  identifier!: string;

  @ApiPropertyOptional()
  blockId?: string;

  @ApiProperty({ enum: RelationType })
  relationType!: RelationType;
}

export class ResidentMatchResponseDto {
  @ApiProperty()
  personId!: string;

  @ApiProperty({ example: 'Maria da Silva' })
  fullName!: string;

  @ApiPropertyOptional({ example: '+5511987654321' })
  phone?: string;

  @ApiProperty({ type: () => [ResidentMatchUnitDto] })
  units!: ResidentMatchUnitDto[];
}

export class LinkUnitDto {
  @ApiProperty()
  @IsUUID()
  unitId!: string;

  @ApiProperty({ enum: RelationType })
  @IsEnum(RelationType)
  relationType!: RelationType;

  @ApiPropertyOptional({ example: '2026-10-01', description: 'Padrão: hoje' })
  @IsOptional()
  @IsDateString({ strict: true })
  startDate?: string;
}

export class UnlinkUnitDto {
  @ApiProperty()
  @IsUUID()
  unitId!: string;

  @ApiPropertyOptional({ example: '2026-10-31', description: 'Padrão: hoje' })
  @IsOptional()
  @IsDateString({ strict: true })
  endDate?: string;
}

export class ListResidentsQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  unitId?: string;

  @ApiPropertyOptional({ default: false, description: 'Inclui vínculos encerrados' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeEnded?: boolean;
}

export class ResidentResponseDto {
  @ApiProperty()
  personUnitId!: string;

  @ApiProperty()
  personId!: string;

  @ApiProperty({ example: 'Maria da Silva' })
  fullName!: string;

  @ApiPropertyOptional({ example: '+5511987654321' })
  phone?: string;

  @ApiPropertyOptional({ example: '4705', description: 'Apenas os últimos dígitos do CPF' })
  cpfLast4?: string;

  @ApiProperty()
  unitId!: string;

  @ApiProperty({ example: '101' })
  unitIdentifier!: string;

  @ApiPropertyOptional({ example: 'Torre A' })
  blockName?: string;

  @ApiProperty({ enum: RelationType })
  relationType!: string;

  @ApiProperty({ example: '2026-10-01' })
  startDate!: string;

  @ApiPropertyOptional({ example: '2026-10-31' })
  endDate?: string;
}

export class PaginatedResidentsResponseDto {
  @ApiProperty({ type: () => [ResidentResponseDto] })
  data!: ResidentResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}

export class PersonUnitResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  personId!: string;

  @ApiProperty()
  unitId!: string;

  @ApiProperty({ enum: RelationType })
  relationType!: RelationType;

  @ApiProperty({ example: '2026-10-01' })
  startDate!: string;

  @ApiPropertyOptional({ example: '2026-10-31' })
  endDate?: string;
}

export class ResidentUpdatePayloadDto {
  @ApiPropertyOptional({ example: 'Maria da Silva Souza' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  fullName?: string;

  @ApiPropertyOptional({ example: '+5511912345678' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}

export class CreateRequestDto {
  @ApiProperty({ enum: RequestType })
  @IsEnum(RequestType)
  type!: RequestType;

  @ApiProperty({ type: () => ResidentUpdatePayloadDto })
  @ValidateNested()
  @Type(() => ResidentUpdatePayloadDto)
  payload!: ResidentUpdatePayloadDto;
}

export class ListRequestsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: RequestStatus })
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;
}

export class RequestResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ enum: RequestType })
  type!: RequestType;

  @ApiProperty({ type: () => ResidentUpdatePayloadDto })
  payload!: ResidentUpdatePayloadDto;

  @ApiProperty({ enum: RequestStatus })
  status!: RequestStatus;

  @ApiProperty()
  requestedByUserId!: string;

  @ApiPropertyOptional({
    example: 'Maria da Silva',
    description: 'Nome atual de quem pediu; vem na listagem',
  })
  requesterName?: string;

  @ApiPropertyOptional()
  reviewedByUserId?: string;

  @ApiPropertyOptional()
  reviewedAt?: Date;

  @ApiProperty()
  createdAt!: Date;
}

export class PaginatedRequestsResponseDto {
  @ApiProperty({ type: () => [RequestResponseDto] })
  data!: RequestResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}
