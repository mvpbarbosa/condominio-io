export const INVITATION_TOKEN_GENERATOR = Symbol('InvitationTokenGenerator');

export interface GeneratedInvitationToken {
  token: string;
  tokenHash: string;
}

// O token vai para quem convida repassar; o banco guarda apenas o hash (RN-017).
export interface InvitationTokenGenerator {
  generate(): GeneratedInvitationToken;
  hash(token: string): string;
}
