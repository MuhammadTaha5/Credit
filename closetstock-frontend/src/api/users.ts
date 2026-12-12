import { apiClient } from "./client";
import type { ApiResponse } from "../types/auth";
import type {
  GetUsersData,
  GetUsersParams,
  UsersStats,
} from "../types/users";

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
