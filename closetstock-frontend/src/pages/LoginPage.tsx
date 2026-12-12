import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Check,
  Eye,
  EyeOff,
  LockKeyhole,
  Moon,
  Palette,
  Sun,
  UserRound,
} from "lucide-react";
import { getApiErrorMessage } from "../api/client";
import { useAuth } from "../context/auth-context";
import { ACCENT_OPTIONS, useTheme } from "../context/theme-context";

interface LoginLocationState {
  successMessage?: string;
}

export function LoginPage() {
  const { theme, accent, setTheme, setAccent } = useTheme();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as LoginLocationState | null;

  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const successMessage = !error ? locationState?.successMessage : "";

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password) {
      setError("Please enter both username and password.");
      return;
    }

    setLoading(true);

    try {
      await login({
        username: trimmedUsername,
        password,
      });

      navigate("/dashboard", { replace: true });
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          "Unable to sign in. Please check your credentials."
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="page-decoration decoration-one" />
      <div className="page-decoration decoration-two" />

      <section className="login-layout">
        <div className="login-card">
          <div className="brand-section">
            <img
              src="/logo.png"
              alt="Khadija's logo"
              className="brand-logo"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />

            <h1>Khadija's</h1>
            <p>Welcome back! Sign in to continue.</p>
          </div>

          <form onSubmit={handleLogin} className="login-form" noValidate>
            <div className="form-field">
              <label htmlFor="username">Username</label>

              <div className="input-wrapper">
                <UserRound size={19} className="input-icon" />
                <input
                  id="username"
                  type="text"
                  placeholder="Enter your username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  autoComplete="username"
                  disabled={loading}
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="password">Password</label>

              <div className="input-wrapper">
                <LockKeyhole size={19} className="input-icon" />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  disabled={loading}
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={loading}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            {successMessage && (
              <div className="success-message" role="status">
                {successMessage}
              </div>
            )}

            {error && (
              <div className="error-message" role="alert">
                {error}
              </div>
            )}

            <button type="submit" className="login-button" disabled={loading}>
              {loading ? "Signing in..." : "Log In"}
            </button>
          </form>

          <p className="login-footer">Secure access to your account</p>
        </div>

        <aside className="theme-panel">
          <div className="theme-panel-heading">
            <div className="theme-icon">
              <Palette size={20} />
            </div>
            <div>
              <h2>Theme Preview</h2>
              <p>Customize your experience</p>
            </div>
          </div>

          <div className="setting-group">
            <h3>Appearance</h3>

            <div className="theme-options">
              <button
                type="button"
                className={`theme-option ${theme === "light" ? "selected" : ""}`}
                onClick={() => setTheme("light")}
              >
                <Sun size={19} />
                <span>Light</span>
                {theme === "light" && <Check size={16} />}
              </button>

              <button
                type="button"
                className={`theme-option ${theme === "dark" ? "selected" : ""}`}
                onClick={() => setTheme("dark")}
              >
                <Moon size={19} />
                <span>Dark</span>
                {theme === "dark" && <Check size={16} />}
              </button>
            </div>
          </div>

          <div className="setting-group">
            <h3>Accent Color</h3>

            <div className="accent-options">
              {ACCENT_OPTIONS.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`accent-option ${
                    accent === item.id ? "selected" : ""
                  }`}
                  onClick={() => setAccent(item.id)}
                  aria-label={`Select ${item.label} accent`}
                  title={item.label}
                >
                  <span style={{ backgroundColor: item.color }} />
                  {accent === item.id && <Check size={15} />}
                </button>
              ))}
            </div>
          </div>

          <div className="preview-note">
            <span className="preview-dot" />
            Changes apply across login and dashboard.
          </div>
        </aside>
      </section>

      <footer className="page-footer">
        © {new Date().getFullYear()} Khadija's. All rights reserved.
      </footer>
    </main>
  );
}
