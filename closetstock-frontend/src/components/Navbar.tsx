import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Menu, X, Zap } from "lucide-react";
import { useAuth } from "../context/auth-context";
import { MinimalThemeControl } from "./MinimalThemeControl";
import { RoleBadge } from "./RoleBadge";

import type { UserRole } from "../types/auth";

interface NavItem {
  to: string;
  label: string;
  isHighlighted?: boolean;
  allowedRoles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/customers", label: "Customers" },
  { to: "/bulk-entry", label: "Bulk Entry", isHighlighted: true },
  { to: "/reports", label: "Reports" },
  { to: "/users", label: "Users", allowedRoles: ["superadmin", "admin"] },
  { to: "/account", label: "My Account" },
];

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  if (!user) {
    return null;
  }

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(user.role)
  );

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);

    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <header className="top-navbar">
      <div className="top-navbar-inner">
        <NavLink
          to="/dashboard"
          className="navbar-brand"
          onClick={() => setMobileMenuOpen(false)}
        >
          {!logoError ? (
            <img
              src="/logo.png"
              alt="Khadija's"
              className="navbar-logo"
              onError={() => setLogoError(true)}
            />
          ) : (
            <span className="navbar-brand-fallback">Khadija's</span>
          )}
        </NavLink>

        <nav className="navbar-links" aria-label="Main navigation">
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                [
                  "navbar-link",
                  item.isHighlighted ? "navbar-link--bulk" : "",
                  isActive ? "active" : "",
                ]
                  .filter(Boolean)
                  .join(" ")
              }
            >
              {item.isHighlighted && (
                <Zap size={14} className="bulk-zap-icon" fill="currentColor" />
              )}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="navbar-actions">
          <MinimalThemeControl />

          <div className="navbar-user">
            <span className="navbar-user-name">{user.full_name}</span>
            <RoleBadge role={user.role} />
          </div>

          <button
            type="button"
            className="navbar-logout-btn"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? "Logging out..." : "Logout"}
          </button>

          <button
            type="button"
            className="navbar-mobile-toggle"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="navbar-mobile-drawer">
          <div className="navbar-mobile-user">
            <span className="navbar-user-name">{user.full_name}</span>
            <RoleBadge role={user.role} />
          </div>

          <nav className="navbar-mobile-links" aria-label="Mobile navigation">
            {visibleNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  [
                    "navbar-mobile-link",
                    item.isHighlighted ? "navbar-link--bulk" : "",
                    isActive ? "active" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")
                }
              >
                {item.isHighlighted && (
                  <Zap size={14} className="bulk-zap-icon" fill="currentColor" />
                )}
                <span>{item.label}</span>
              </NavLink>
            ))}
          </nav>

          <button
            type="button"
            className="navbar-mobile-logout"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            {loggingOut ? "Logging out..." : "Logout"}
          </button>
        </div>
      )}
    </header>
  );
}
