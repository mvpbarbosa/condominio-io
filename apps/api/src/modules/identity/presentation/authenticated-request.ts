export interface AuthenticatedUser {
  userId: string;
  tenantId: string;
}

export interface AuthenticatedRequest {
  auth?: AuthenticatedUser;
  headers: Record<string, string | string[] | undefined>;
}
