import { createContext, useContext } from "react";
import type { AuthUser, LoginPayload } from "../types/auth";

export interface AuthContextValue {
  user: AuthUser | null;
  isCheckingAuth: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  clearAuth: () => void;
  refreshUser: () => Promise<AuthUser | null>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined
);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
