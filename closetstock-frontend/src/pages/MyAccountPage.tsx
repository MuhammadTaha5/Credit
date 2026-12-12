import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { changePasswordRequest } from "../api/auth";
import { getApiErrorMessage } from "../api/client";
import { RoleBadge } from "../components/RoleBadge";
import { useAuth } from "../context/auth-context";

export function MyAccountPage() {
  const { user, clearAuth } = useAuth();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!user) {
    return null;
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!currentPassword) {
      setError("Current password is required.");
      return;
    }

    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }

    if (newPassword.length > 128) {
      setError("New password cannot exceed 128 characters.");
      return;
    }

    if (newPassword === currentPassword) {
      setError("New password must be different from current password.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("New password and confirm password do not match.");
      return;
    }

    setSubmitting(true);

    try {
      const message = await changePasswordRequest({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      clearAuth();
      navigate("/login", {
        replace: true,
        state: { successMessage: message },
      });
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to change password. Please try again later."
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="account-page">
      <section className="account-summary-card">
        <div className="account-summary-main">
          <div className="account-summary-title">
            <h1>My Account</h1>
            <RoleBadge role={user.role} />
          </div>
          <p className="account-summary-subtitle">
            Manage your profile details and update your account password.
          </p>
        </div>

        <div className="account-summary-meta">
          <div className="account-meta-item">
            <span className="session-label">Full Name</span>
            <span className="session-value">{user.full_name}</span>
          </div>
          <div className="account-meta-item">
            <span className="session-label">Username</span>
            <span className="session-value">@{user.username}</span>
          </div>
          <div className="account-meta-item">
            <span className="session-label">User ID</span>
            <span className="session-value">#{user.id}</span>
          </div>
        </div>
      </section>

      <section className="change-password-card">
        <h2>Change My Password</h2>

        <form
          onSubmit={handleSubmit}
          className="change-password-form"
          noValidate
        >
          <div className="account-field">
            <label htmlFor="currentPassword">Current Password</label>
            <div className="account-input-wrap">
              <input
                id="currentPassword"
                type={showCurrent ? "text" : "password"}
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                disabled={submitting}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowCurrent((prev) => !prev)}
                aria-label={
                  showCurrent ? "Hide current password" : "Show current password"
                }
                disabled={submitting}
              >
                {showCurrent ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="account-field">
            <label htmlFor="newPassword">New Password (min 8)</label>
            <div className="account-input-wrap">
              <input
                id="newPassword"
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                disabled={submitting}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowNew((prev) => !prev)}
                aria-label={
                  showNew ? "Hide new password" : "Show new password"
                }
                disabled={submitting}
              >
                {showNew ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="account-field">
            <label htmlFor="confirmPassword">Confirm New Password</label>
            <div className="account-input-wrap">
              <input
                id="confirmPassword"
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                disabled={submitting}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={
                  showConfirm
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                disabled={submitting}
              >
                {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {error && (
            <div className="error-message" role="alert">
              {error}
            </div>
          )}

          <div>
            <button
              type="submit"
              className="change-password-btn"
              disabled={submitting}
            >
              {submitting ? "Changing Password..." : "Change Password"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
