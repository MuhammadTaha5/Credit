
export type UserRole = 'superadmin' | 'admin' | 'user';

export interface AuthenticatedUser {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export {};
