import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import { createUserRequest } from "../api/users";
import type { UserRole } from "../types/auth";

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]+$/;

export function AddUserPage() {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<UserRole>("user");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const trimmedUsername = username.trim();

    if (trimmedUsername.length < 3) {
      setError("Username must contain at least 3 characters.");
      return;
    }

    if (trimmedUsername.length > 50) {
      setError("Username cannot exceed 50 characters.");
      return;
    }

    if (!USERNAME_REGEX.test(trimmedUsername)) {
      setError(
        "Username can only contain letters, numbers, dots, underscores, and hyphens."
      );
      return;
    }

    if (password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    if (password.length > 128) {
      setError("Password cannot exceed 128 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);

    try {
      const result = await createUserRequest({
        username: trimmedUsername,
        password,
        confirmPassword,
        role,
      });

      navigate("/users", {
        replace: true,
        state: {
          successMessage: `${result.message} (@${result.user.username})`,
        },
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to create user account."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="add-user-page">
      <header className="add-user-header-card">
        <h1>Add User</h1>
      </header>

      <section className="add-user-card">
        <form onSubmit={handleSubmit} className="add-user-form" noValidate>
          <div className="add-user-row add-user-row--two">
            <div className="account-field">
              <label htmlFor="add-username">
                Username <span className="required-star">*</span>
              </label>
              <div className="account-input-wrap">
                <input
                  id="add-username"
                  type="text"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="e.g. new_employee"
                  autoComplete="off"
                  disabled={submitting}
                />
              </div>
            </div>

            <div className="account-field">
              <label htmlFor="add-role">Role</label>
              <select
                id="add-role"
                className="edit-user-select"
                value={role}
                onChange={(event) => setRole(event.target.value as UserRole)}
                disabled={submitting}
              >
                <option value="user">user</option>
                <option value="admin">admin</option>
                <option value="superadmin">superadmin</option>
              </select>
            </div>
          </div>

          <div className="add-user-row add-user-row--two">
            <div className="account-field">
              <label htmlFor="add-password">
                Password <span className="required-star">*</span>
              </label>
              <div className="account-input-wrap">
                <input
                  id="add-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Min 8 characters"
                  autoComplete="new-password"
                  disabled={submitting}
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={submitting}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="account-field">
              <label htmlFor="add-confirm-password">
                Confirm Password <span className="required-star">*</span>
              </label>
              <div className="account-input-wrap">
                <input
                  id="add-confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  disabled={submitting}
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
                  disabled={submitting}
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </div>
          </div>

          <p className="add-user-note">
            The initial full name will match the username and can be updated
            anytime from Edit User.
          </p>

          {error && (
            <div className="error-message" role="alert">
              {error}
            </div>
          )}

          <div className="add-user-actions">
            <button
              type="submit"
              className="create-user-btn"
              disabled={submitting}
            >
              {submitting ? "Creating User..." : "Create User"}
            </button>

            <Link to="/users" className="add-user-cancel-link">
              Cancel
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
