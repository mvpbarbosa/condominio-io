import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { PageMetaDto, PageQueryDto } from '../../../core/pagination/page.dto';

export class CreateParkingSpaceDto {
  @ApiProperty({ example: 'G-01' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  identifier!: string;

  @ApiPropertyOptional({ description: 'Unidade dona da vaga' })
  @IsOptional()
  @IsUUID()
  unitId?: string;
}

export class AssignParkingSpaceDto {
  @ApiProperty({ nullable: true, description: 'Unidade dona da vaga; null devolve ao condomínio' })
  @ValidateIf((body: AssignParkingSpaceDto) => body.unitId !== null)
  @IsUUID()
  unitId!: string | null;
}

export class ListParkingSpacesQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  unitId?: string;
}

export class ParkingSpaceResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'G-01' })
  identifier!: string;

  @ApiPropertyOptional()
  unitId?: string;

  @ApiPropertyOptional({ example: '101' })
  unitIdentifier?: string;

  @ApiProperty()
  createdAt!: Date;
}

export class PaginatedParkingSpacesResponseDto {
  @ApiProperty({ type: () => [ParkingSpaceResponseDto] })
  data!: ParkingSpaceResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}

export class RegisterVehicleDto {
  @ApiProperty({ example: 'ABC1D23', description: 'Placa antiga ou Mercosul' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  plate!: string;

  @ApiPropertyOptional({ example: 'Onix' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  model?: string;

  @ApiPropertyOptional({ example: 'Prata' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  color?: string;
}

export class VehicleResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  unitId!: string;

  @ApiProperty({ example: 'ABC1D23' })
  plate!: string;

  @ApiPropertyOptional({ example: 'Onix' })
  model?: string;

  @ApiPropertyOptional({ example: 'Prata' })
  color?: string;

  @ApiProperty()
  createdAt!: Date;
}
