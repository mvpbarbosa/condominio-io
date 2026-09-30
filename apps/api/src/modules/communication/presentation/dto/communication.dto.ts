import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PageMetaDto } from '../../../../core/pagination/page.dto';
import { AudienceScope } from '../../domain/entities/communication';

export class AudienceDto {
  @ApiProperty({ enum: AudienceScope })
  @IsEnum(AudienceScope)
  scope!: AudienceScope;

  @ApiPropertyOptional({ description: 'Bloco, unidade ou usuário; ausente no condomínio inteiro' })
  @IsOptional()
  @IsUUID()
  targetId?: string;
}

export class CreateCommunicationDto {
  @ApiProperty({ example: 'Manutenção da piscina' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title!: string;

  @ApiProperty({ example: 'A piscina fica fechada no sábado para limpeza.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body!: string;

  @ApiProperty({ type: () => [AudienceDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AudienceDto)
  audiences!: AudienceDto[];
}

export class EditCommunicationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body?: string;

  @ApiPropertyOptional({ type: () => [AudienceDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AudienceDto)
  audiences?: AudienceDto[];
}

export class CommunicationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ type: () => [AudienceDto] })
  audiences!: AudienceDto[];

  @ApiProperty({ description: 'Rascunho enquanto não publicado' })
  status!: 'DRAFT' | 'PUBLISHED';

  @ApiPropertyOptional()
  publishedAt?: Date;

  @ApiProperty()
  createdBy!: string;

  @ApiProperty()
  createdAt!: Date;
}

export class PaginatedCommunicationsResponseDto {
  @ApiProperty({ type: () => [CommunicationResponseDto] })
  data!: CommunicationResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}
