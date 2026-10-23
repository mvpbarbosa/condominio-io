import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PageMetaDto, PageQueryDto } from '../../../../core/pagination/page.dto';
import { SpaceStatus } from '../../domain/entities/space';
import { ReservationMode } from '../../domain/value-objects/space-rules';

const TIME = /^([01]\d|2[0-4]):[0-5]\d$/;

export class CancellationPolicyDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  allowCancellation!: boolean;

  @ApiProperty({ example: 1440, description: 'Antecedência mínima para cancelar, em minutos' })
  @IsInt()
  minimumCancellationAdvance!: number;
}

export class ScheduleEntryDto {
  @ApiProperty({ example: 6, description: '0 = domingo, 6 = sábado' })
  @IsInt()
  weekday!: number;

  @ApiProperty({ example: '10:00' })
  @Matches(TIME)
  startTime!: string;

  @ApiProperty({
    example: '22:00',
    description: 'Antes do início, termina no dia seguinte (ex.: 12:00 às 02:00)',
  })
  @Matches(TIME)
  endTime!: string;
}

export class SpaceRulesDto {
  @ApiProperty({ example: 40 })
  @IsInt()
  capacity!: number;

  @ApiProperty({ example: 30 })
  @IsInt()
  guestLimit!: number;

  @ApiProperty({ example: false })
  @IsBoolean()
  approvalRequired!: boolean;

  @ApiPropertyOptional({
    enum: ReservationMode,
    default: ReservationMode.Fixed,
    description: 'FIXED: blocos da duração; FULL_PERIOD: a faixa de funcionamento inteira',
  })
  @IsOptional()
  @IsEnum(ReservationMode)
  reservationMode?: ReservationMode;

  @ApiPropertyOptional({
    example: 240,
    description: 'Duração da reserva, em minutos; obrigatória no modo FIXED',
  })
  @IsOptional()
  @IsInt()
  reservationDuration?: number;

  @ApiProperty({ example: 1440, description: 'Antecedência mínima, em minutos' })
  @IsInt()
  minimumAdvance!: number;

  @ApiProperty({ example: 86400, description: 'Antecedência máxima, em minutos' })
  @IsInt()
  maximumAdvance!: number;

  @ApiProperty({ type: () => CancellationPolicyDto })
  @ValidateNested()
  @Type(() => CancellationPolicyDto)
  cancellationPolicy!: CancellationPolicyDto;

  @ApiPropertyOptional({ example: 2, description: 'Máximo de reservas por unidade no período' })
  @IsOptional()
  @IsInt()
  reservationLimit?: number;

  @ApiPropertyOptional({ example: '150.00', description: 'Taxa de referência; cobrança é externa' })
  @IsOptional()
  @IsString()
  @MaxLength(12)
  fee?: string;
}

export class CreateSpaceDto extends SpaceRulesDto {
  @ApiProperty({ example: 'Salão de Festas' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @ApiProperty({ example: 'party_hall', description: 'Categoria livre' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  type!: string;

  @ApiPropertyOptional({ type: () => [ScheduleEntryDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ScheduleEntryDto)
  schedule?: ScheduleEntryDto[];
}

// Limite e taxa são as regras opcionais: ausentes ficam como estão, e null tira a regra.
export class UpdateSpaceDto extends PartialType(
  OmitType(SpaceRulesDto, ['reservationLimit', 'fee'] as const),
) {
  @ApiPropertyOptional({
    example: 2,
    nullable: true,
    description: 'Máximo de reservas por unidade no período; null tira o limite',
  })
  @IsOptional()
  @IsInt()
  reservationLimit?: number | null;

  @ApiPropertyOptional({
    example: '150.00',
    nullable: true,
    description: 'Taxa de referência; null tira a taxa',
  })
  @IsOptional()
  @IsString()
  @MaxLength(12)
  fee?: string | null;

  @ApiPropertyOptional({ example: 'Salão de Festas Principal' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ example: 'party_hall' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  type?: string;

  @ApiPropertyOptional({ enum: SpaceStatus })
  @IsOptional()
  @IsEnum(SpaceStatus)
  status?: SpaceStatus;
}

export class ReplaceScheduleDto {
  @ApiProperty({ type: () => [ScheduleEntryDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ScheduleEntryDto)
  entries!: ScheduleEntryDto[];
}

export class ScheduleExceptionDto {
  @ApiProperty({ example: '2026-12-25' })
  @IsDateString({ strict: true })
  date!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  isClosed!: boolean;

  @ApiPropertyOptional({ example: '10:00' })
  @IsOptional()
  @Matches(TIME)
  startTime?: string;

  @ApiPropertyOptional({ example: '14:00' })
  @IsOptional()
  @Matches(TIME)
  endTime?: string;
}

export class BlockSpaceDto {
  @ApiProperty({ example: '2026-10-10T13:00:00.000Z' })
  @IsDateString()
  startAt!: string;

  @ApiProperty({ example: '2026-10-10T20:00:00.000Z' })
  @IsDateString()
  endAt!: string;

  @ApiProperty({ example: 'Manutenção elétrica' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reason!: string;
}

export class ListSpacesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: SpaceStatus })
  @IsOptional()
  @IsEnum(SpaceStatus)
  status?: SpaceStatus;
}

export class AvailabilityQueryDto {
  @ApiProperty({ example: '2026-10-10' })
  @IsDateString({ strict: true })
  date!: string;
}

export class PeriodDto {
  @ApiProperty()
  startAt!: Date;

  @ApiProperty()
  endAt!: Date;
}

export class ScheduleExceptionResponseDto {
  @ApiProperty({ example: '2026-12-25' })
  date!: string;

  @ApiProperty()
  isClosed!: boolean;

  @ApiPropertyOptional({ example: '10:00' })
  startTime?: string;

  @ApiPropertyOptional({ example: '14:00' })
  endTime?: string;
}

export class SpaceBlockResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  startAt!: Date;

  @ApiProperty()
  endAt!: Date;

  @ApiProperty()
  reason!: string;
}

export class SpaceResponseDto extends SpaceRulesDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  type!: string;

  @ApiProperty({ enum: SpaceStatus })
  status!: SpaceStatus;

  @ApiProperty({ type: () => [ScheduleEntryDto] })
  schedule!: ScheduleEntryDto[];

  @ApiProperty({ type: () => [ScheduleExceptionResponseDto] })
  exceptions!: ScheduleExceptionResponseDto[];

  @ApiProperty({ type: () => [SpaceBlockResponseDto] })
  blocks!: SpaceBlockResponseDto[];
}

export class PaginatedSpacesResponseDto {
  @ApiProperty({ type: () => [SpaceResponseDto] })
  data!: SpaceResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}

export class AvailabilityResponseDto {
  @ApiProperty({ example: '2026-10-10' })
  date!: string;

  @ApiProperty({ example: 'America/Sao_Paulo' })
  timeZone!: string;

  @ApiProperty({ enum: ReservationMode })
  reservationMode!: ReservationMode;

  @ApiPropertyOptional({ example: 240, description: 'Ausente no modo FULL_PERIOD' })
  reservationDurationMinutes?: number;

  @ApiProperty({ type: () => [PeriodDto], description: 'Horário do dia sem os bloqueios' })
  openWindows!: PeriodDto[];

  @ApiProperty({ type: () => [PeriodDto], description: 'Janelas sem reserva ativa' })
  freeWindows!: PeriodDto[];

  @ApiProperty({ type: () => [PeriodDto], description: 'Horários reserváveis agora' })
  slots!: PeriodDto[];
}
