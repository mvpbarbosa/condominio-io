import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ALL_PERMISSION_KEYS, type PermissionKey } from '../../domain/permissions';

export class RolePermissionsDto {
  @ApiProperty({ enum: ALL_PERMISSION_KEYS, isArray: true })
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(ALL_PERMISSION_KEYS, { each: true })
  permissionKeys!: PermissionKey[];
}

export class CreateRoleDto extends RolePermissionsDto {
  @ApiProperty({ example: 'zelador' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;
}

export class RoleResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'zelador' })
  name!: string;

  @ApiProperty({ example: false, description: 'Papéis padrão não podem ter permissões alteradas' })
  isSystemDefault!: boolean;

  @ApiProperty({ enum: ALL_PERMISSION_KEYS, isArray: true })
  permissionKeys!: readonly string[];
}
