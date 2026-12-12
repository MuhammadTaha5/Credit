import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import { getUsersRequest, getUsersStatsRequest } from "../api/users";
import { RoleBadge } from "../components/RoleBadge";
import { useAuth } from "../context/auth-context";
import type { UserRole } from "../types/auth";
import type {
  SortOrder,
  UserListItem,
  UserSortField,
  UsersPagination,
  UsersStats,
  UserStatus,
} from "../types/users";

const DEFAULT_PAGINATION: UsersPagination = {
  page: 1,
  limit: 10,
  totalItems: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};

function formatDateTime(value: string | null): string {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  const pad = (num: number) => String(num).padStart(2, "0");

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

interface SortableHeaderProps {
  label: string;
  field: UserSortField;
  activeField: UserSortField;
  sortOrder: SortOrder;
  onSort: (field: UserSortField) => void;
}

function SortableHeader({
  label,
  field,
  activeField,
  sortOrder,
  onSort,
}: SortableHeaderProps) {
  const isActive = activeField === field;

  return (
    <th
      aria-sort={
        isActive ? (sortOrder === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        className={`table-sort-btn ${isActive ? "active" : ""}`}
        onClick={() => onSort(field)}
      >
        <span>{label}</span>
        {isActive ? (
          sortOrder === "asc" ? (
            <ArrowUp size={13} />
          ) : (
            <ArrowDown size={13} />
          )
        ) : (
          <ArrowUpDown size={13} className="table-sort-idle" />
        )}
      </button>
    </th>
  );
}

export function UsersPage() {
  const { user: currentUser } = useAuth();

  const [users, setUsers] = useState<UserListItem[]>([]);
  const [pagination, setPagination] =
    useState<UsersPagination>(DEFAULT_PAGINATION);
  const [stats, setStats] = useState<UsersStats | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRole | "">("");
  const [statusFilter, setStatusFilter] = useState<UserStatus | "">("");
  const [sortBy, setSortBy] = useState<UserSortField>("createdAt");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [loading, setLoading] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [error, setError] = useState("");
  const [selectedUser, setSelectedUser] = useState<UserListItem | null>(null);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) {
      return;
    }

    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      setDebouncedSearch(trimmed);
      setPage(1);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedSearch]);

  useEffect(() => {
    let active = true;

    const fetchStats = async () => {
      try {
        const result = await getUsersStatsRequest();
        if (active) {
          setStats(result);
        }
      } catch {
        // Keep previous/null stats if failed; main table error banner handles API failures.
      } finally {
        if (active) {
          setStatsLoading(false);
        }
      }
    };

    void fetchStats();

    return () => {
      active = false;
    };
  }, [refreshTick]);

  useEffect(() => {
    let active = true;

    const fetchUsers = async () => {
      try {
        const data = await getUsersRequest({
          page,
          limit,
          search: debouncedSearch || undefined,
          role: roleFilter || undefined,
          status: statusFilter || undefined,
          sortBy,
          sortOrder,
        });

        if (active) {
          setUsers(data.users);
          setPagination(data.pagination);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            getApiErrorMessage(err, "Unable to load users. Please try again.")
          );
          setUsers([]);
          setPagination(DEFAULT_PAGINATION);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchUsers();

    return () => {
      active = false;
    };
  }, [
    page,
    limit,
    debouncedSearch,
    roleFilter,
    statusFilter,
    sortBy,
    sortOrder,
    refreshTick,
  ]);

  useEffect(() => {
    if (!selectedUser) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedUser(null);
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [selectedUser]);

  const handleSort = (field: UserSortField) => {
    setLoading(true);
    setError("");
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder(field === "username" || field === "fullName" ? "asc" : "desc");
    }
    setPage(1);
  };

  const handleClearFilters = () => {
    setLoading(true);
    setError("");
    setSearchInput("");
    setDebouncedSearch("");
    setRoleFilter("");
    setStatusFilter("");
    setPage(1);
  };

  const handleRefresh = () => {
    setLoading(true);
    setStatsLoading(true);
    setError("");
    setRefreshTick((prev) => prev + 1);
  };

  const isSuperadmin = currentUser?.role === "superadmin";
  const hasActiveFilters = Boolean(
    debouncedSearch || roleFilter || statusFilter
  );

  const startItem =
    pagination.totalItems === 0
      ? 0
      : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(
    pagination.page * pagination.limit,
    pagination.totalItems
  );

  const isCurrentAccount = (item: UserListItem) =>
    currentUser !== null &&
    item.id === currentUser.id &&
    item.username === currentUser.username;

  return (
    <div className="users-page">
      <header className="users-page-header">
        <div>
          <h1>User Management</h1>
          <p>Manage system users, roles and account access.</p>
        </div>

        <button
          type="button"
          className="users-refresh-btn"
          onClick={handleRefresh}
          disabled={loading}
          aria-label="Refresh users list"
        >
          <RefreshCw size={15} className={loading ? "spin" : ""} />
          <span>Refresh</span>
        </button>
      </header>

      <section className="users-stats-grid" aria-label="User summary">
        <article className="users-stat-card">
          <span className="users-stat-icon users-stat-icon--total">
            <Users size={18} />
          </span>
          <strong className="users-stat-value">
            {statsLoading && !stats ? "—" : (stats?.total ?? 0)}
          </strong>
          <span className="users-stat-label">Total users</span>
        </article>

        <article className="users-stat-card">
          <span className="users-stat-icon users-stat-icon--active">
            <UserCheck size={18} />
          </span>
          <strong className="users-stat-value">
            {statsLoading && !stats ? "—" : (stats?.active ?? 0)}
          </strong>
          <span className="users-stat-label">Active</span>
        </article>

        <article className="users-stat-card">
          <span className="users-stat-icon users-stat-icon--inactive">
            <UserX size={18} />
          </span>
          <strong className="users-stat-value">
            {statsLoading && !stats ? "—" : (stats?.inactive ?? 0)}
          </strong>
          <span className="users-stat-label">Inactive</span>
        </article>
      </section>

      <section className="users-table-card">
        <div className="users-card-header">
          <h2>All Users</h2>
          <span className="users-count-pill">
            {pagination.totalItems}{" "}
            {pagination.totalItems === 1 ? "account" : "accounts"}
          </span>
        </div>

        <div className="users-controls">
          <div className="users-search-wrap">
            <Search size={17} className="users-search-icon" />
            <input
              type="text"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search username or name..."
              aria-label="Search username or name"
            />
            {searchInput && (
              <button
                type="button"
                className="users-search-clear"
                onClick={() => {
                  setLoading(true);
                  setError("");
                  setSearchInput("");
                  setDebouncedSearch("");
                  setPage(1);
                }}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="users-filter-row">
            <select
              className="users-filter-select"
              value={roleFilter}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setRoleFilter(event.target.value as UserRole | "");
                setPage(1);
              }}
              aria-label="Filter by role"
            >
              <option value="">All roles</option>
              <option value="superadmin">Superadmin</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
            </select>

            <select
              className="users-filter-select"
              value={statusFilter}
              onChange={(event) => {
                setLoading(true);
                setError("");
                setStatusFilter(event.target.value as UserStatus | "");
                setPage(1);
              }}
              aria-label="Filter by status"
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </div>

        {error ? (
          <div className="users-feedback users-feedback--error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="users-retry-btn"
              onClick={handleRefresh}
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="users-feedback" role="status">
            <div className="auth-loading-spinner" />
            <span>Loading users...</span>
          </div>
        ) : users.length === 0 ? (
          <div className="users-feedback">
            <p className="users-empty-title">No matching users found</p>
            <p className="users-empty-subtitle">
              {hasActiveFilters
                ? "Try adjusting your search or filter criteria."
                : "There are no user accounts to display."}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                className="users-retry-btn"
                onClick={handleClearFilters}
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Table */}
            <div className="users-table-wrap">
              <table className="users-table">
                <thead>
                  <tr>
                    <SortableHeader
                      label="USERNAME"
                      field="username"
                      activeField={sortBy}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <SortableHeader
                      label="FULL NAME"
                      field="fullName"
                      activeField={sortBy}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <SortableHeader
                      label="ROLE"
                      field="role"
                      activeField={sortBy}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <th>STATUS</th>
                    <SortableHeader
                      label="LAST LOGIN"
                      field="lastLogin"
                      activeField={sortBy}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <SortableHeader
                      label="CREATED"
                      field="createdAt"
                      activeField={sortBy}
                      sortOrder={sortOrder}
                      onSort={handleSort}
                    />
                    <th className="users-actions-col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((item) => (
                    <tr key={`${item.id}-${item.username}`}>
                      <td>
                        <div className="users-username-cell">
                          <span className="users-username">{item.username}</span>
                          {isCurrentAccount(item) && (
                            <span className="users-you-tag">(you)</span>
                          )}
                        </div>
                      </td>
                      <td>{item.fullName}</td>
                      <td>
                        <RoleBadge role={item.role} />
                      </td>
                      <td>
                        <span
                          className={`status-badge status-badge--${item.status}`}
                        >
                          {item.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="users-date-cell">
                        {formatDateTime(item.lastLogin)}
                      </td>
                      <td className="users-date-cell">
                        {formatDateTime(item.createdAt)}
                      </td>
                      <td className="users-actions-cell">
                        <button
                          type="button"
                          className="users-row-action"
                          onClick={() => setSelectedUser(item)}
                        >
                          <span>{isSuperadmin ? "Edit" : "View"}</span>
                          <ArrowRight size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="users-mobile-list">
              {users.map((item) => (
                <article
                  key={`mobile-${item.id}-${item.username}`}
                  className="users-mobile-card"
                >
                  <div className="users-mobile-card-top">
                    <div className="users-mobile-identity">
                      <div className="users-username-cell">
                        <span className="users-username">{item.username}</span>
                        {isCurrentAccount(item) && (
                          <span className="users-you-tag">(you)</span>
                        )}
                      </div>
                      <span className="users-mobile-fullname">
                        {item.fullName}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="users-row-action"
                      onClick={() => setSelectedUser(item)}
                    >
                      <span>{isSuperadmin ? "Edit" : "View"}</span>
                      <ArrowRight size={13} />
                    </button>
                  </div>

                  <div className="users-mobile-badges">
                    <RoleBadge role={item.role} />
                    <span
                      className={`status-badge status-badge--${item.status}`}
                    >
                      {item.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="users-mobile-dates">
                    <div>
                      <span className="users-mobile-date-label">Last login:</span>{" "}
                      <span>{formatDateTime(item.lastLogin)}</span>
                    </div>
                    <div>
                      <span className="users-mobile-date-label">Created:</span>{" "}
                      <span>{formatDateTime(item.createdAt)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        <div className="users-card-footer">
          <p className="users-permission-note">
            {isSuperadmin ? (
              <>
                As <strong>super admin</strong>, you can manage every account.
              </>
            ) : (
              <>
                As <strong>admin</strong>, you have view access to system accounts.
              </>
            )}
          </p>

          <div className="users-pagination">
            <div className="users-pagination-info">
              <span>
                Showing {startItem}–{endItem} of {pagination.totalItems}
              </span>
              <select
                className="users-limit-select"
                value={limit}
                onChange={(event) => {
                  setLoading(true);
                  setError("");
                  setLimit(Number(event.target.value));
                  setPage(1);
                }}
                aria-label="Rows per page"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>

            <div className="users-pagination-buttons">
              <button
                type="button"
                className="users-page-btn"
                disabled={!pagination.hasPreviousPage || loading}
                onClick={() => {
                  setLoading(true);
                  setError("");
                  setPage((prev) => Math.max(1, prev - 1));
                }}
              >
                <ChevronLeft size={15} />
                <span>Previous</span>
              </button>

              <span className="users-page-indicator">
                Page {pagination.totalPages === 0 ? 0 : pagination.page} of{" "}
                {pagination.totalPages}
              </span>

              <button
                type="button"
                className="users-page-btn"
                disabled={!pagination.hasNextPage || loading}
                onClick={() => {
                  setLoading(true);
                  setError("");
                  setPage((prev) => prev + 1);
                }}
              >
                <span>Next</span>
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {selectedUser && (
        <div
          className="users-modal-backdrop"
          role="presentation"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="users-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="users-modal-header">
              <div>
                <h3 id="user-detail-title">{selectedUser.fullName}</h3>
                <span className="users-modal-username">
                  @{selectedUser.username}
                </span>
              </div>
              <button
                type="button"
                className="users-modal-close"
                onClick={() => setSelectedUser(null)}
                aria-label="Close user details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="users-modal-body">
              <div className="users-modal-row">
                <span className="session-label">User ID</span>
                <span className="session-value">#{selectedUser.id}</span>
              </div>
              <div className="users-modal-row">
                <span className="session-label">Role</span>
                <RoleBadge role={selectedUser.role} />
              </div>
              <div className="users-modal-row">
                <span className="session-label">Status</span>
                <span
                  className={`status-badge status-badge--${selectedUser.status}`}
                >
                  {selectedUser.status.toUpperCase()}
                </span>
              </div>
              <div className="users-modal-row">
                <span className="session-label">Last Login</span>
                <span className="session-value">
                  {formatDateTime(selectedUser.lastLogin)}
                </span>
              </div>
              <div className="users-modal-row">
                <span className="session-label">Created At</span>
                <span className="session-value">
                  {formatDateTime(selectedUser.createdAt)}
                </span>
              </div>
            </div>

            <p className="users-modal-note">
              {isSuperadmin
                ? "Account editing endpoints (role updates, activation, and edits) are not connected yet."
                : "Read-only user view. Only superadmin accounts can modify user records."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
