import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PageMetaDto, PageQueryDto } from '../../../../core/pagination/page.dto';
import { MembershipStatus } from '../../domain/entities/condominium-membership';

const MAX_ROLES_PER_MEMBER = 20;

export class ListMembersQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: MembershipStatus })
  @IsOptional()
  @IsEnum(MembershipStatus)
  status?: MembershipStatus;

  @ApiPropertyOptional({ description: 'Só membros com este papel' })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

export class ReplaceMemberRolesDto {
  @ApiProperty({ type: [String], description: 'Papéis do condomínio; substitui a lista inteira' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ROLES_PER_MEMBER)
  @IsUUID('all', { each: true })
  roleIds!: string[];
}

export class MemberRoleDto {
  @ApiProperty()
  id!: string;

  @ApiProperty({ example: 'administrador' })
  name!: string;
}

export class MemberResponseDto {
  @ApiProperty()
  membershipId!: string;

  @ApiProperty()
  userId!: string;

  @ApiProperty({ description: 'Pessoa do acesso, usada em POST /residents/:personId/link-unit' })
  personId!: string;

  @ApiProperty({ example: 'Maria da Silva' })
  fullName!: string;

  @ApiProperty({ example: 'maria@exemplo.com' })
  email!: string;

  @ApiProperty({ example: 'ACTIVE', description: 'Situação do acesso na plataforma' })
  userStatus!: string;

  @ApiProperty({ enum: MembershipStatus, description: 'Situação do vínculo neste condomínio' })
  status!: MembershipStatus;

  @ApiProperty({ type: () => [MemberRoleDto] })
  roles!: MemberRoleDto[];

  @ApiProperty()
  createdAt!: Date;
}

export class PaginatedMembersResponseDto {
  @ApiProperty({ type: () => [MemberResponseDto] })
  data!: MemberResponseDto[];

  @ApiProperty({ type: () => PageMetaDto })
  meta!: PageMetaDto;
}
