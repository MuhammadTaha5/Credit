import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";
import type {
  ChangeUserRolePayload,
  CreateUserPayload,
  GetUsersData,
  GetUsersParams,
  ResetUserPasswordPayload,
  UpdateUserPayload,
  UpdateUserStatusPayload,
  UserListItem,
  UsersStats,
} from "../types/users";

interface SingleUserData {
  user: UserListItem;
}

export async function getUsersRequest(
  params: GetUsersParams = {}
): Promise<GetUsersData> {
  const cleanParams: Record<string, string | number> = {};

  if (params.page !== undefined) cleanParams.page = params.page;
  if (params.limit !== undefined) cleanParams.limit = params.limit;
  if (params.search && params.search.trim()) {
    cleanParams.search = params.search.trim();
  }
  if (params.role) cleanParams.role = params.role;
  if (params.status) cleanParams.status = params.status;
  if (params.sortBy) cleanParams.sortBy = params.sortBy;
  if (params.sortOrder) cleanParams.sortOrder = params.sortOrder;

  const response = await apiClient.get<ApiResponse<GetUsersData>>("/users", {
    params: cleanParams,
  });

  const data = response.data.data;
  if (!response.data.success || !data) {
    throw new Error(response.data.message || "Unable to retrieve users.");
  }

  return data;
}

export async function getUsersStatsRequest(): Promise<UsersStats> {
  const [activeRes, inactiveRes] = await Promise.all([
    getUsersRequest({ status: "active", page: 1, limit: 1 }),
    getUsersRequest({ status: "inactive", page: 1, limit: 1 }),
  ]);

  const active = activeRes.pagination.totalItems;
  const inactive = inactiveRes.pagination.totalItems;

  return {
    total: active + inactive,
    active,
    inactive,
  };
}

export async function getUserByIdRequest(id: number): Promise<UserListItem> {
  const response = await apiClient.get<ApiResponse<SingleUserData>>(
    `/users/${id}`
  );

  const user = response.data.data?.user;
  if (!response.data.success || !user) {
    throw new Error(response.data.message || "Unable to load user details.");
  }

  return user;
}

export async function updateUserRequest(
  id: number,
  payload: UpdateUserPayload
): Promise<UserListItem> {
  const response = await apiClient.patch<ApiResponse<SingleUserData>>(
    `/users/${id}`,
    payload
  );

  const user = response.data.data?.user;
  if (!response.data.success || !user) {
    throw new Error(response.data.message || "Unable to update user.");
  }

  return user;
}

export async function changeUserRoleRequest(
  id: number,
  payload: ChangeUserRolePayload
): Promise<UserListItem> {
  const response = await apiClient.patch<ApiResponse<SingleUserData>>(
    `/users/${id}/role`,
    payload
  );

  const user = response.data.data?.user;
  if (!response.data.success || !user) {
    throw new Error(response.data.message || "Unable to update user role.");
  }

  return user;
}

export async function resetUserPasswordRequest(
  id: number,
  payload: ResetUserPasswordPayload
): Promise<string> {
  const response = await apiClient.patch<ApiResponse<unknown>>(
    `/users/${id}/password`,
    payload
  );

  if (!response.data.success) {
    throw new Error(
      response.data.message || "Unable to reset user password."
    );
  }

  return response.data.message || "User password reset successfully";
}

export async function updateUserStatusRequest(
  id: number,
  payload: UpdateUserStatusPayload
): Promise<{ user: UserListItem; message: string }> {
  const response = await apiClient.patch<ApiResponse<SingleUserData>>(
    `/users/${id}/status`,
    payload
  );

  const user = response.data.data?.user;
  if (!response.data.success || !user) {
    throw new Error(response.data.message || "Unable to update user status.");
  }

  return {
    user,
    message:
      response.data.message ||
      (payload.isActive
        ? "User account unblocked successfully"
        : "User account blocked successfully"),
  };
}

export async function createUserRequest(
  payload: CreateUserPayload
): Promise<{ user: UserListItem; message: string }> {
  const response = await apiClient.post<ApiResponse<SingleUserData>>(
    "/users",
    payload
  );

  const user = response.data.data?.user;
  if (!response.data.success || !user) {
    throw new Error(response.data.message || "Unable to create user account.");
  }

  return {
    user,
    message: response.data.message || "User account created successfully",
  };
}
