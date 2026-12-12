import { apiClient } from "./client";
import type {
  ApiResponse,
  AuthUser,
  ChangePasswordPayload,
  LoginPayload,
} from "../types/auth";

interface AuthUserData {
  user: AuthUser;
}

export async function loginRequest(payload: LoginPayload): Promise<AuthUser> {
  const response = await apiClient.post<ApiResponse<AuthUserData>>(
    "/auth/login",
    payload
  );

  const user = response.data.data?.user;
  if (!response.data.success || !user) {
    throw new Error(response.data.message || "Login failed.");
  }

  return user;
}

export async function getMeRequest(): Promise<AuthUser> {
  const response = await apiClient.get<ApiResponse<AuthUserData>>("/auth/me");

  const user = response.data.data?.user;
  if (!response.data.success || !user) {
    throw new Error("Unable to verify authenticated session.");
  }

  return user;
}

export async function logoutRequest(): Promise<void> {
  await apiClient.post<ApiResponse<null>>("/auth/logout");
}

export async function changePasswordRequest(
  payload: ChangePasswordPayload
): Promise<string> {
  const response = await apiClient.post<ApiResponse<null>>(
    "/auth/change-password",
    payload
  );

  if (!response.data.success) {
    throw new Error(response.data.message || "Unable to change password.");
  }

  return (
    response.data.message || "Password changed successfully. Please log in again."
  );
}
