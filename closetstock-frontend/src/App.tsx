import { useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  Sun,
  Moon,
  Palette,
  LockKeyhole,
  UserRound,
  Check,
} from "lucide-react";
import "./App.css";

type Theme = "light" | "dark";
type Accent = "blue" | "emerald" | "rose";

const accents: { id: Accent; label: string; color: string }[] = [
  { id: "blue", label: "Blue", color: "#2563eb" },
  { id: "emerald", label: "Emerald", color: "#059669" },
  { id: "rose", label: "Rose", color: "#e11d48" },
];

function App() {
  const [theme, setTheme] = useState<Theme>(() => {
    return (localStorage.getItem("khadijas-theme") as Theme) || "light";
  });

  const [accent, setAccent] = useState<Accent>(() => {
    return (localStorage.getItem("khadijas-accent") as Accent) || "blue";
  });

  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.accent = accent;

    localStorage.setItem("khadijas-theme", theme);
    localStorage.setItem("khadijas-accent", accent);
  }, [theme, accent]);

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }

    // Backend authentication will be connected in the next stage.
    setLoading(true);

    try {
      await new Promise((resolve) => setTimeout(resolve, 700));
      setError("Frontend preview only. Backend login is not connected yet.");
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

          <form onSubmit={handleLogin} className="login-form">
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
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            {error && <div className="error-message">{error}</div>}

            <button type="submit" className="login-button" disabled={loading}>
              {loading ? "Please wait..." : "Log In"}
            </button>
          </form>

          <p className="login-footer">
            Secure access to your account
          </p>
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
              {accents.map((item) => (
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
            Changes apply instantly to the login page.
          </div>
        </aside>
      </section>

      <footer className="page-footer">
        © {new Date().getFullYear()} Khadija's. All rights reserved.
      </footer>
    </main>
  );
}

export default App;