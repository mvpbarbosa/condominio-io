import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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
import { ReservationStatus } from '../../domain/entities/reservation-status';

export class GuestDto {
  @ApiProperty({ example: 'Ana Souza' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({ example: '+5511912345678' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}

export class VisitorVehicleDto {
  @ApiProperty({ example: 'ABC1D23' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  plate!: string;

  @ApiPropertyOptional({ example: 'Onix prata' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  model?: string;
}

export class CreateReservationDto {
  @ApiProperty()
  @IsUUID()
  spaceId!: string;

  @ApiProperty()
  @IsUUID()
  unitId!: string;

  @ApiProperty({ example: '2026-10-10T19:00:00.000Z' })
  @IsDateString()
  startAt!: string;

  @ApiProperty({ example: '2026-10-10T23:00:00.000Z' })
  @IsDateString()
  endAt!: string;

  @ApiPropertyOptional({ type: () => [GuestDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => GuestDto)
  guests?: GuestDto[];

  @ApiPropertyOptional({ type: () => [VisitorVehicleDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => VisitorVehicleDto)
  visitorVehicles?: VisitorVehicleDto[];
}

export class ListReservationsQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  unitId?: string;

  @ApiPropertyOptional({ enum: ReservationStatus })
  @IsOptional()
  @IsEnum(ReservationStatus)
  status?: ReservationStatus;

  @ApiPropertyOptional({ description: 'Início a partir deste instante' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Início antes deste instante' })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export class GuestResponseDto {
  @ApiProperty()
  name!: string;

  @ApiPropertyOptional()
  phone?: string;
}

export class VisitorVehicleResponseDto {
  @ApiProperty({ example: 'ABC1D23' })
  plate!: string;

  @ApiPropertyOptional()
  model?: string;
}

export class ReservationResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  spaceId!: string;

  @ApiProperty()
  unitId!: string;

  @ApiProperty()
  requestedByUserId!: string;

  @ApiProperty({ enum: ReservationStatus })
  status!: ReservationStatus;

  @ApiProperty()
  startAt!: Date;

  @ApiProperty()
  endAt!: Date;

  @ApiPropertyOptional({ description: 'Prazo da reserva pendente' })
  expiresAt?: Date;

  @ApiProperty()
  guestCount!: number;

  @ApiProperty({ type: () => [GuestResponseDto] })
  guests!: GuestResponseDto[];

  @ApiProperty({ type: () => [VisitorVehicleResponseDto] })
  visitorVehicles!: VisitorVehicleResponseDto[];

  @ApiProperty()
  createdAt!: Date;
}

export class PaginatedReservationsResponseDto {
  @ApiProperty({ type: () => [ReservationResponseDto] })
  data!: ReservationResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}
