import type { Request } from 'express';

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone?: string | null;
  authProvider: string;
  role: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  authTokenJti?: string;
  authTokenExp?: number;
}
