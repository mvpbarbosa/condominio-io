import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '../domain/permissions';

export const REQUIRED_PERMISSIONS = 'condominio:required-permissions';

export const RequirePermissions = (
  ...permissions: PermissionKey[]
): MethodDecorator & ClassDecorator => SetMetadata(REQUIRED_PERMISSIONS, permissions);
