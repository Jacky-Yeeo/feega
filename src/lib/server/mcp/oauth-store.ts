export type OAuthClient = { id: string; name: string; redirectUris: string[]; createdAt: number };

export type AuthCode = {
  hash: string;
  clientId: string;
  userId: string;
  redirectUri: string;
  challenge: string;
  resource: string;
  expiresAt: number;
};

export type TokenGrant = {
  accessHash: string;
  refreshHash: string;
  clientId: string;
  userId: string;
  resource: string;
  accessExpiresAt: number;
  refreshExpiresAt: number;
  createdAt?: number;
};

export type OAuthStore = {
  saveClient: (client: OAuthClient) => Promise<void>;
  client: (id: string) => Promise<OAuthClient | null>;
  saveCode: (code: AuthCode) => Promise<void>;
  takeCode: (hash: string) => Promise<AuthCode | null>;
  saveGrant: (grant: TokenGrant) => Promise<void>;
  grantByAccess: (hash: string) => Promise<TokenGrant | null>;
  takeByRefresh: (hash: string) => Promise<TokenGrant | null>;
  revoke: (hash: string) => Promise<void>;
  grantsOf: (userId: string) => Promise<TokenGrant[]>;
  revokeApp: (userId: string, clientId: string) => Promise<void>;
};
