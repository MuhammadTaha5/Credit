import type { UserRole } from "./auth";

export type UserStatus = "active" | "inactive";

export type UserSortField =
  | "username"
  | "fullName"
  | "role"
  | "lastLogin"
  | "createdAt";

export type SortOrder = "asc" | "desc";

export interface UserListItem {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
  status: UserStatus;
  lastLogin: string | null;
  createdAt: string;
}

export interface UsersPagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface GetUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: UserRole;
  status?: UserStatus;
  sortBy?: UserSortField;
  sortOrder?: SortOrder;
}

export interface GetUsersData {
  users: UserListItem[];
  pagination: UsersPagination;
  stats: UsersStats;
}

export interface UsersStats {
  total: number;
  active: number;
  inactive: number;
}

export interface UpdateUserPayload {
  username: string;
  fullName: string;
}

export interface ChangeUserRolePayload {
  role: UserRole;
}

export interface ResetUserPasswordPayload {
  newPassword: string;
  confirmPassword: string;
}

export interface UpdateUserStatusPayload {
  isActive: boolean;
}

export interface CreateUserPayload {
  username: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
}
