import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import {
  changeUserRoleRequest,
  getUserByIdRequest,
  resetUserPasswordRequest,
  updateUserRequest,
  updateUserStatusRequest,
} from "../api/users";
import { RoleBadge } from "../components/RoleBadge";
import { useAuth } from "../context/auth-context";
import type { UserRole } from "../types/auth";
import type { UserListItem } from "../types/users";

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]+$/;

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

export function EditUserPage() {
  const { id } = useParams<{ id: string }>();
  const { user: currentUser, refreshUser } = useAuth();

  const numericId = Number(id);
  const isValidId = Boolean(id) && Number.isInteger(numericId) && numericId > 0;

  const [targetUser, setTargetUser] = useState<UserListItem | null>(null);
  const [loading, setLoading] = useState(isValidId);
  const [loadError, setLoadError] = useState(
    isValidId ? "" : "Invalid user ID."
  );

  // Details form state
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [selectedRole, setSelectedRole] = useState<UserRole>("user");
  const [detailsError, setDetailsError] = useState("");
  const [detailsSuccess, setDetailsSuccess] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);

  // Reset password form state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Access status state
  const [statusError, setStatusError] = useState("");
  const [statusSuccess, setStatusSuccess] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);

  useEffect(() => {
    if (!isValidId) {
      return;
    }

    let active = true;

    const fetchUser = async () => {
      try {
        const fetched = await getUserByIdRequest(numericId);
        if (active) {
          setTargetUser(fetched);
          setUsername(fetched.username);
          setFullName(fetched.fullName);
          setSelectedRole(fetched.role);
          setLoadError("");
        }
      } catch (err) {
        if (active) {
          setLoadError(
            getApiErrorMessage(err, "Unable to load user details.")
          );
          setTargetUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void fetchUser();

    return () => {
      active = false;
    };
  }, [numericId, isValidId]);

  const isSuperadmin = currentUser?.role === "superadmin";
  const isSelf =
    currentUser !== null &&
    targetUser !== null &&
    targetUser.id === currentUser.id;

  const handleSaveDetails = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!targetUser || !isSuperadmin) return;

    setDetailsError("");
    setDetailsSuccess("");

    const trimmedUsername = username.trim();
    const trimmedFullName = fullName.trim();

    if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
      setDetailsError("Username must be between 3 and 50 characters.");
      return;
    }

    if (!USERNAME_REGEX.test(trimmedUsername)) {
      setDetailsError("Username contains invalid characters.");
      return;
    }

    if (trimmedFullName.length < 2 || trimmedFullName.length > 100) {
      setDetailsError("Full name must be between 2 and 100 characters.");
      return;
    }

    const detailsChanged =
      trimmedUsername !== targetUser.username ||
      trimmedFullName !== targetUser.fullName;
    const roleChanged = !isSelf && selectedRole !== targetUser.role;

    setSavingDetails(true);

    try {
      let latestUser = targetUser;

      if (detailsChanged || !roleChanged) {
        latestUser = await updateUserRequest(targetUser.id, {
          username: trimmedUsername,
          fullName: trimmedFullName,
        });
      }

      if (roleChanged) {
        latestUser = await changeUserRoleRequest(targetUser.id, {
          role: selectedRole,
        });
      }

      setTargetUser(latestUser);
      setUsername(latestUser.username);
      setFullName(latestUser.fullName);
      setSelectedRole(latestUser.role);

      if (isSelf) {
        await refreshUser();
      }

      if (detailsChanged && roleChanged) {
        setDetailsSuccess("User details and role updated successfully.");
      } else if (roleChanged) {
        setDetailsSuccess("User role updated successfully.");
      } else {
        setDetailsSuccess("User updated successfully.");
      }
    } catch (err) {
      setDetailsError(
        getApiErrorMessage(err, "Unable to update user details.")
      );
    } finally {
      setSavingDetails(false);
    }
  };

  const handleResetPassword = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!targetUser || !isSuperadmin) return;

    setPasswordError("");
    setPasswordSuccess("");

    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      return;
    }

    if (newPassword.length > 128) {
      setPasswordError("New password cannot exceed 128 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match.");
      return;
    }

    setSavingPassword(true);

    try {
      const message = await resetUserPasswordRequest(targetUser.id, {
        newPassword,
        confirmPassword,
      });

      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess(message);
    } catch (err) {
      setPasswordError(
        getApiErrorMessage(err, "Unable to reset user password.")
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!targetUser || !isSuperadmin || savingStatus) return;

    setStatusError("");
    setStatusSuccess("");
    setSavingStatus(true);

    try {
      const nextActive = targetUser.status !== "active";
      const result = await updateUserStatusRequest(targetUser.id, {
        isActive: nextActive,
      });

      setTargetUser(result.user);
      setStatusSuccess(result.message);
    } catch (err) {
      setStatusError(
        getApiErrorMessage(err, "Unable to update user status.")
      );
    } finally {
      setSavingStatus(false);
    }
  };

  if (loading) {
    return (
      <div className="edit-user-page">
        <div className="edit-user-card users-feedback" role="status">
          <div className="auth-loading-spinner" />
          <span>Loading user details...</span>
        </div>
      </div>
    );
  }

  if (loadError || !targetUser) {
    return (
      <div className="edit-user-page">
        <div className="edit-user-card users-feedback users-feedback--error" role="alert">
          <span>{loadError || "User not found."}</span>
        </div>
        <Link to="/users" className="back-to-users-link">
          <ArrowLeft size={15} />
          <span>Back to users</span>
        </Link>
      </div>
    );
  }

  const isActiveUser = targetUser.status === "active";

  return (
    <div className="edit-user-page">
      <header className="edit-user-header-card">
        <h1>
          {isSuperadmin ? "Edit User" : "User Details"} — {targetUser.username}
        </h1>

        <div className="edit-user-badges">
          <RoleBadge role={targetUser.role} />
          <span className={`status-badge status-badge--${targetUser.status}`}>
            {targetUser.status.toUpperCase()}
          </span>
        </div>
      </header>

      <div className="edit-user-grid">
        <section className="edit-user-card">
          <h2>Details</h2>

          <form
            onSubmit={handleSaveDetails}
            className="edit-user-form"
            noValidate
          >
            <div className="account-field">
              <label htmlFor="edit-username">Username</label>
              <div className="account-input-wrap">
                <input
                  id="edit-username"
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  disabled={!isSuperadmin || savingDetails}
                  autoComplete="off"
                />
              </div>
            </div>

            <div className="account-field">
              <label htmlFor="edit-fullName">Full Name</label>
              <div className="account-input-wrap">
                <input
                  id="edit-fullName"
                  type="text"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  disabled={!isSuperadmin || savingDetails}
                />
              </div>
            </div>

            <div className="account-field">
              <label htmlFor="edit-role">Role</label>
              {isSuperadmin && !isSelf ? (
                <select
                  id="edit-role"
                  className="edit-user-select"
                  value={selectedRole}
                  onChange={(event) =>
                    setSelectedRole(event.target.value as UserRole)
                  }
                  disabled={savingDetails}
                >
                  <option value="superadmin">superadmin</option>
                  <option value="admin">admin</option>
                  <option value="user">user</option>
                </select>
              ) : (
                <div className="account-input-wrap account-input-wrap--disabled">
                  <input
                    id="edit-role"
                    type="text"
                    value={targetUser.role}
                    disabled
                    readOnly
                  />
                </div>
              )}

              {isSelf && (
                <span className="edit-user-helper">
                  You can't change your own role.
                </span>
              )}

              {!isSuperadmin && (
                <span className="edit-user-helper">
                  Only superadmin accounts can edit user details.
                </span>
              )}
            </div>

            {detailsSuccess && (
              <div className="success-message" role="status">
                {detailsSuccess}
              </div>
            )}

            {detailsError && (
              <div className="error-message" role="alert">
                {detailsError}
              </div>
            )}

            {isSuperadmin && (
              <div>
                <button
                  type="submit"
                  className="change-password-btn"
                  disabled={savingDetails}
                >
                  {savingDetails ? "Saving..." : "Save Details"}
                </button>
              </div>
            )}
          </form>
        </section>

        {isSuperadmin ? (
          <section className="edit-user-card">
            <h2>Change Password</h2>

            <form
              onSubmit={handleResetPassword}
              className="edit-user-form"
              noValidate
            >
              <div className="account-field">
                <label htmlFor="reset-new-password">New Password</label>
                <div className="account-input-wrap">
                  <input
                    id="reset-new-password"
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    autoComplete="new-password"
                    disabled={savingPassword}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={
                      showNewPassword ? "Hide new password" : "Show new password"
                    }
                    disabled={savingPassword}
                  >
                    {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="account-field">
                <label htmlFor="reset-confirm-password">
                  Confirm New Password
                </label>
                <div className="account-input-wrap">
                  <input
                    id="reset-confirm-password"
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete="new-password"
                    disabled={savingPassword}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                    disabled={savingPassword}
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>
                </div>
              </div>

              {passwordSuccess && (
                <div className="success-message" role="status">
                  {passwordSuccess}
                </div>
              )}

              {passwordError && (
                <div className="error-message" role="alert">
                  {passwordError}
                </div>
              )}

              <div>
                <button
                  type="submit"
                  className="change-password-btn"
                  disabled={savingPassword}
                >
                  {savingPassword ? "Updating..." : "Change Password"}
                </button>
              </div>
            </form>
          </section>
        ) : (
          <section className="edit-user-card">
            <h2>Account Activity</h2>
            <div className="edit-user-readonly-meta">
              <div className="users-modal-row">
                <span className="session-label">User ID</span>
                <span className="session-value">#{targetUser.id}</span>
              </div>
              <div className="users-modal-row">
                <span className="session-label">Last Login</span>
                <span className="session-value">
                  {formatDateTime(targetUser.lastLogin)}
                </span>
              </div>
              <div className="users-modal-row">
                <span className="session-label">Created At</span>
                <span className="session-value">
                  {formatDateTime(targetUser.createdAt)}
                </span>
              </div>
            </div>
          </section>
        )}
      </div>

      {isSuperadmin && (
        <section className="edit-user-card edit-user-access-card">
          <h2>Access</h2>

          <div className="edit-user-access-row">
            <button
              type="button"
              className={
                isActiveUser ? "access-block-btn" : "access-unblock-btn"
              }
              onClick={handleToggleStatus}
              disabled={savingStatus}
            >
              {savingStatus
                ? "Updating..."
                : isActiveUser
                  ? "Block this user"
                  : "Unblock this user"}
            </button>

            <span className="edit-user-helper">
              {isActiveUser
                ? "Blocked users cannot log in."
                : "Unblock this user to restore login access."}
            </span>
          </div>

          {statusSuccess && (
            <div className="success-message" role="status">
              {statusSuccess}
            </div>
          )}

          {statusError && (
            <div className="error-message" role="alert">
              {statusError}
            </div>
          )}
        </section>
      )}

      <div>
        <Link to="/users" className="back-to-users-link">
          <ArrowLeft size={15} />
          <span>Back to users</span>
        </Link>
      </div>
    </div>
  );
}
