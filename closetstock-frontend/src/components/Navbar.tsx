import { useState, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserCircle,
  Users,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "../context/auth-context";
import { MinimalThemeControl } from "./MinimalThemeControl";
import { RoleBadge } from "./RoleBadge";

import type { UserRole } from "../types/auth";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  allowedRoles?: UserRole[];
  isHighlighted?: boolean;
}

interface NavbarProps {
  children: ReactNode;
}

const NAV_ITEMS: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/customers", label: "Customers", icon: Users },
  {
    to: "/bulk-entry",
    label: "Bulk Entry",
    icon: Zap,
    isHighlighted: true,
  },
  { to: "/reports", label: "Reports", icon: FileText },
  {
    to: "/users",
    label: "Users",
    icon: Users,
    allowedRoles: ["superadmin", "admin"],
  },
  { to: "/account", label: "My Account", icon: UserCircle },
];

export function Navbar({ children }: NavbarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  if (!user) {
    return null;
  }

  const visibleNavItems = NAV_ITEMS.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(user.role)
  );
  const activeItem = visibleNavItems.find(
    (item) =>
      location.pathname === item.to ||
      location.pathname.startsWith(`${item.to}/`)
  );
  const userInitials = user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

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
    <div
      className={`dashboard-shell${isCollapsed ? " is-sidebar-collapsed" : ""}`}
    >
      {mobileMenuOpen && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`dashboard-sidebar${mobileMenuOpen ? " is-mobile-open" : ""}`}
        aria-label="Sidebar"
      >
        <div className="sidebar-brand-row">
          <NavLink
            to="/dashboard"
            className="sidebar-brand"
            aria-label="Khadija's dashboard"
            onClick={() => setMobileMenuOpen(false)}
          >
            {!logoError ? (
              <img
                src="/logo.png"
                alt=""
                className="sidebar-logo"
                onError={() => setLogoError(true)}
              />
            ) : (
              <span className="sidebar-brand-mark">K</span>
            )}
          </NavLink>

          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={() => setIsCollapsed((previous) => !previous)}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!isCollapsed}
          >
            {isCollapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </button>

          <button
            type="button"
            className="sidebar-mobile-close"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={19} />
          </button>
        </div>

        <nav className="sidebar-navigation" aria-label="Main navigation">
          <span className="sidebar-section-label">Workspace</span>
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={isCollapsed ? item.label : undefined}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  [
                    "sidebar-link",
                    item.isHighlighted ? "sidebar-link--highlighted" : "",
                    isActive ? "active" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")
                }
              >
                <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
                <span className="sidebar-link-label">{item.label}</span>
                {item.isHighlighted && (
                  <span className="sidebar-link-tag">Quick</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-profile">
            <span className="sidebar-avatar" aria-hidden="true">
              {userInitials || "U"}
            </span>
            <div className="sidebar-profile-details">
              <span className="sidebar-profile-name">{user.full_name}</span>
              <RoleBadge role={user.role} />
            </div>
          </div>
          <button
            type="button"
            className="sidebar-logout-btn"
            onClick={handleLogout}
            disabled={loggingOut}
            title={isCollapsed ? "Log out" : undefined}
          >
            <LogOut size={17} aria-hidden="true" />
            <span>{loggingOut ? "Logging out..." : "Log out"}</span>
          </button>
        </div>
      </aside>

      <div className="dashboard-workspace">
        <header className="dashboard-topbar">
          <div className="topbar-leading">
            <button
              type="button"
              className="topbar-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu size={20} />
            </button>
            <div className="topbar-page-heading">
              <span className="topbar-eyebrow">Workspace</span>
              <span className="topbar-page-title">
                {activeItem?.label ?? "Dashboard"}
              </span>
            </div>
          </div>

          <div className="topbar-actions">
            <MinimalThemeControl />
            <div className="topbar-user">
              <span className="topbar-avatar" aria-hidden="true">
                {userInitials || "U"}
              </span>
              <span className="topbar-user-name">{user.full_name}</span>
            </div>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}
